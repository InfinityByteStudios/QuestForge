import { z } from 'zod';

/**
 * Environment variable schema
 * Validates all required configuration at startup to fail fast
 */
const envSchema = z.object({
  // Node environment
  NODE_ENV: z.enum(['development', 'production', 'test']).default('development'),
  
  // Server configuration
  PORT: z.string().regex(/^\d+$/).transform(Number).default('5000'),
  SESSION_SECRET: z.string().min(32, 'SESSION_SECRET must be at least 32 characters'),
  
  // Firebase configuration (optional in development)
  FIREBASE_PROJECT_ID: z.string().optional(),
  FIREBASE_CLIENT_EMAIL: z.string().email().optional(),
  FIREBASE_PRIVATE_KEY: z.string().optional(),
  FIREBASE_API_KEY: z.string().optional(),
  FIREBASE_AUTH_DOMAIN: z.string().optional(),
  FIREBASE_STORAGE_BUCKET: z.string().optional(),
  FIREBASE_MESSAGING_SENDER_ID: z.string().optional(),
  FIREBASE_APP_ID: z.string().optional(),
});

export type Env = z.infer<typeof envSchema>;

/**
 * Validate environment variables
 * Call this at application startup to ensure all required config is present
 * 
 * @throws {Error} If validation fails
 * @returns {Env} Validated and typed environment variables
 */
export function validateEnv(): Env {
  try {
    const env = envSchema.parse(process.env);
    
    // In production, Firebase config is required
    if (env.NODE_ENV === 'production') {
      const requiredFirebaseVars = [
        'FIREBASE_PROJECT_ID',
        'FIREBASE_CLIENT_EMAIL', 
        'FIREBASE_PRIVATE_KEY',
      ];
      
      const missing = requiredFirebaseVars.filter(key => !process.env[key]);
      if (missing.length > 0) {
        throw new Error(
          `Missing required Firebase configuration in production: ${missing.join(', ')}`
        );
      }
    }
    
    return env;
  } catch (error) {
    if (error instanceof z.ZodError) {
      console.error('❌ Environment validation failed:');
      console.error('');
      error.errors.forEach(err => {
        console.error(`  - ${err.path.join('.')}: ${err.message}`);
      });
      console.error('');
      console.error('Please check your .env file and ensure all required variables are set.');
      console.error('See .env.example for reference.');
    } else {
      console.error('❌ Environment validation error:', error);
    }
    process.exit(1);
  }
}

/**
 * Get validated environment variables
 * Safe to use after calling validateEnv()
 */
export const env = validateEnv();
