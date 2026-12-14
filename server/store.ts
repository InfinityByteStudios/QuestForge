import { hasDatabase } from "./db";
import { MemStorage, type IStorage } from "./storage";
import { PgStorage } from "./pgStorage";

/**
 * Neon (Postgres) when DATABASE_URL is set, otherwise in-memory.
 * The in-memory fallback is only meant for local development and tests.
 */
export const storage: IStorage & MemStorage = hasDatabase() ? new PgStorage() : new MemStorage();

export const storageMode: "neon" | "memory" = hasDatabase() ? "neon" : "memory";
