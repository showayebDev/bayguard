import { Database } from "bun:sqlite";
import { drizzle } from "drizzle-orm/bun-sqlite";

const rawPath = process.env.DB_FILE_NAME || "bay-interlock.sqlite";
const dbPath = rawPath.replace(/^file:/, "");

const sqlite = new Database(dbPath, { create: true });

sqlite.exec("PRAGMA journal_mode = WAL;");
sqlite.exec("PRAGMA busy_timeout = 5000;");
sqlite.exec("PRAGMA foreign_keys = ON;");

export const db = drizzle({ client: sqlite });
export { sqlite };