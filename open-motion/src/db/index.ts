import { DatabaseSync } from "node:sqlite";
import { mkdirSync, lstatSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { config } from "../config.js";
import { logger } from "../utils/logger.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const DEFAULT_DATA_DIR = join(__dirname, "..", "..", "data");
const DB_PATH = config.DB_PATH ?? join(DEFAULT_DATA_DIR, "openmotion.db");
const DATA_DIR = dirname(DB_PATH);

let _db: DatabaseSync | null = null;

export function getDb(): DatabaseSync {
  if (_db) return _db;
  mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(DB_PATH);
  db.exec("PRAGMA journal_mode = WAL;");
  db.exec("PRAGMA foreign_keys = ON;");
  _db = db;
  logger.info("SQLite opened");
  return db;
}

export const dataDir = DATA_DIR;
export const exportsDir = join(DATA_DIR, "exports");
export const renderedDir = join(DATA_DIR, "rendered");

export function ensureDirs() {
  mkdirSync(DATA_DIR, { recursive: true, mode: 0o700 });
  mkdirSync(exportsDir, { recursive: true, mode: 0o700 });
  mkdirSync(renderedDir, { recursive: true, mode: 0o700 });
}

/** Parse a JSON column that may be NULL into a typed object (with fallback). */
export function parseJson<T>(value: unknown, fallback: T): T {
  if (typeof value !== "string") return fallback;
  try {
    return JSON.parse(value) as T;
  } catch {
    return fallback;
  }
}

/** Only serve regular export files directly beneath the export directory. */
export function exportFile(filename: string) {
  if (!/^[a-zA-Z0-9_-]+\.(html|mp4|gif|webm)$/i.test(filename)) return null;
  const file = join(exportsDir, filename);
  return lstatSync(file, { throwIfNoEntry: false })?.isFile() ? file : null;
}
