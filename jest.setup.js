// Tests always run against in-memory storage, never a real Neon database.
process.env.NODE_ENV = 'test';
delete process.env.DATABASE_URL;
