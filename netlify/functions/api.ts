import type { Handler, HandlerResponse } from '@netlify/functions';
import serverless from 'serverless-http';
import express from 'express';
import cors from 'cors';
import { registerApiRoutes } from '../../server/routes';
import healthRoutes from '../../server/routes/health';

let cached: ReturnType<typeof serverless> | undefined;

function getServerlessHandler() {
  if (cached) return cached;

  const app = express();

  app.use(cors({
    origin: true,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'OPTIONS', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Requested-With'],
  }));
  app.use(express.json({ limit: '1mb' }));
  app.use(express.urlencoded({ extended: false }));

  app.use('/api', healthRoutes);

  // The exact same routes as the local Express server.
  registerApiRoutes(app);

  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    console.error('Express error:', err);
    res.status(500).json({ message: 'Internal Server Error' });
  });

  app.use('/api', (req, res) => {
    res.status(404).json({ error: 'Not Found', path: req.path, method: req.method });
  });

  cached = serverless(app);
  return cached;
}

export const handler: Handler = async (event, context) => {
  const result = await getServerlessHandler()(event, context);
  return result as HandlerResponse;
};
