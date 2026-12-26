import { isSupabaseConfigured } from "@/lib/config";
import { SqliteDatabaseRepository } from "./sqlite-adapter";
import { SupabaseDatabaseRepository } from "./supabase-adapter";
import type { DatabaseRepository } from "./types";

declare global {
  var __classtonotesDb: DatabaseRepository | undefined;
}

export function getDb(): DatabaseRepository {
  if (!globalThis.__classtonotesDb) {
    if (isSupabaseConfigured()) {
      globalThis.__classtonotesDb = new SupabaseDatabaseRepository();
    } else {
      globalThis.__classtonotesDb = new SqliteDatabaseRepository();
    }
  }
  return globalThis.__classtonotesDb;
}

export type { DatabaseRepository, DashboardSummary, GeneratedAssetRecord } from "./types";
