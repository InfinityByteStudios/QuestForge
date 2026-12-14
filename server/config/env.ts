import { z } from 'zod';

/**
 * Environment variable schema. Validated at startup of the local server only
 * (the Netlify Function does not import this).
 */
const envSchema = z.object({
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  PORT: z.string().regex(/^\d+$/).transform(Number).default('5000'),
  // Neon connection string. Without it the server falls back to in-memory storage.
  DATABASE_URL: z.string().url().optional(),
  // Neon Auth: the JWKS endpoint used to verify player sign-in tokens
  NEON_AUTH_JWKS_URL: z.string().url().optional(),
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(): Env {
  try {
    const env = envSchema.parse(process.env);
    if (env.NODE_ENV === 'production' && !env.DATABASE_URL) {
      throw new Error('DATABASE_URL (Neon) is required in production');
    }
    if (!env.DATABASE_URL) {
      console.warn('⚠️  DATABASE_URL not set: using in-memory storage. Progress is lost on restart.');
    }
    return env;
  } catch (error) {
    if (error instanceof z.ZodError) {
      console.error('❌ Environment validation failed:');
      error.errors.forEach(err => console.error(`  - ${err.path.join('.')}: ${err.message}`));
      console.error('See .env.example for reference.');
    } else {
      console.error('❌ Environment validation error:', error);
    }
    process.exit(1);
  }
}
