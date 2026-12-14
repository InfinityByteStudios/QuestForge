import express, { type Request, Response, NextFunction } from "express";
import { registerRoutes } from "./routes";
import healthRoutes from "./routes/health";
import { setupVite, serveStatic, log } from "./vite";
import { validateEnv } from "./config/env";
import { isAppError } from "./types/errors";

// Validate environment variables before starting server
const env = validateEnv();

const app = express();
app.use(express.json());
app.use(express.urlencoded({ extended: false }));

app.use((req, res, next) => {
  const start = Date.now();
  const path = req.path;
  let capturedJsonResponse: Record<string, unknown> | undefined = undefined;

  const originalResJson = res.json;
  res.json = function (bodyJson, ...args) {
    capturedJsonResponse = bodyJson;
    return originalResJson.apply(res, [bodyJson, ...args]);
  };

  res.on("finish", () => {
    const duration = Date.now() - start;
    if (path.startsWith("/api")) {
      let logLine = `${req.method} ${path} ${res.statusCode} in ${duration}ms`;
      if (capturedJsonResponse) {
        logLine += ` :: ${JSON.stringify(capturedJsonResponse)}`;
      }

      if (logLine.length > 80) {
        logLine = logLine.slice(0, 79) + "…";
      }

      log(logLine);
    }
  });

  next();
});

(async () => {
  app.use("/api", healthRoutes);
  const server = await registerRoutes(app);

  // Global error handler with proper typing
  app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
    // Handle app errors with proper status codes
    if (isAppError(err)) {
      return res.status(err.statusCode).json({
        message: err.message,
        error: process.env.NODE_ENV === 'development' ? err.stack : undefined
      });
    }

    // Log unexpected errors
    log(`❌ Unexpected error: ${err.message}`);
    if (process.env.NODE_ENV === 'development') {
      console.error(err);
    }

    // Don't expose internal errors in production
    const message = process.env.NODE_ENV === 'development'
      ? err.message
      : 'Internal Server Error';

    res.status(500).json({ message });
  });

  // importantly only setup vite in development and after
  // setting up all the other routes so the catch-all route
  // doesn't interfere with the other routes
  if (app.get("env") === "development") {
    await setupVite(app, server);
  } else {
    serveStatic(app);
  }

  // ALWAYS serve the app on the port specified in the environment variable PORT
  // Other ports are firewalled. Default to 5000 if not specified.
  // this serves both the API and the client.
  // It is the only port that is not firewalled.
  const port = parseInt(process.env.PORT || '5000', 10);
  // On Windows, SO_REUSEPORT is not supported and will throw ENOTSUP
  // Only enable reusePort on non-Windows platforms.
  interface ListenOptions {
    port: number;
    host: string;
    reusePort?: boolean;
  }

  const listenOptions: ListenOptions = {
    port,
    host: process.platform === "win32" ? "127.0.0.1" : "0.0.0.0",
  };
  if (process.platform !== "win32") {
    listenOptions.reusePort = true;
  }

  server.listen(listenOptions, () => {
    log(`serving on port ${port}`);
  });
})();
