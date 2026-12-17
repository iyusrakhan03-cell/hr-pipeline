import "server-only";
import { promises as fs } from "fs";
import path from "path";
import type { Db } from "./types";
import { buildSeed, defaultSettings } from "./seed";

// Demo storage: one JSON file on disk (data/db.json), created and filled with
// demo candidates on first use. To go to production, swap this file for a
// Supabase/Postgres version. The rest of the app only calls readDb / updateDb.

export const DATA_DIR = path.join(process.cwd(), "data");
const DB_FILE = path.join(DATA_DIR, "db.json");
export const UPLOAD_DIR = path.join(DATA_DIR, "uploads");

let queue: Promise<unknown> = Promise.resolve();

async function load(): Promise<Db> {
  try {
    const raw = await fs.readFile(DB_FILE, "utf8");
    return normalize(JSON.parse(raw) as Db);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== "ENOENT") throw err;
    const seed = buildSeed();
    await save(seed);
    return seed;
  }
}

async function save(db: Db) {
  await fs.mkdir(DATA_DIR, { recursive: true });
  const tmp = DB_FILE + ".tmp";
  await fs.writeFile(tmp, JSON.stringify(db, null, 2), "utf8");
  await fs.rename(tmp, DB_FILE);
}

export async function readDb(): Promise<Db> {
  await queue;
  return load();
}

/** Serialised read-modify-write so two requests can't overwrite each other. */
export function updateDb<T>(fn: (db: Db) => T | Promise<T>): Promise<T> {
  const run = queue.then(async () => {
    const db = await load();
    const result = await fn(db);
    await save(db);
    return result;
  });
  queue = run.catch(() => undefined);
  return run;
}

/** Upgrade a database file written by an older version of the app. */
function normalize(db: Db): Db {
  db.emails ??= [];
  db.inbound ??= [];
  db.bookings ??= [];
  db.settings = { ...defaultSettings(), ...(db.settings ?? {}) };
  for (const c of db.candidates) {
    c.stageHistory ??= [{ stage: c.stage, at: c.createdAt }];
  }
  return db;
}

export async function resetDb() {
  await updateDb((db) => {
    Object.assign(db, buildSeed());
  });
}

export function newId(prefix: string) {
  return `${prefix}${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
}
