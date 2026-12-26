import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";
import { getStorageDir, isSupabaseConfigured } from "@/lib/config";

function sanitizeRelativePath(relPath: string): string {
  const normalized = path.posix.normalize(relPath.replace(/\\/g, "/")).replace(/^\/+/, "");
  if (normalized.includes("..") || normalized.startsWith("/")) {
    throw new Error("Invalid storage path");
  }
  return normalized;
}

export class StorageService {
  private bucket = process.env.SUPABASE_STORAGE_BUCKET || "classtonotes-assets";

  private getSupabaseClient() {
    return createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.SUPABASE_SERVICE_ROLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } }
    );
  }

  async saveBuffer(
    relativePath: string,
    data: Buffer,
    contentType: string
  ): Promise<string> {
    const cleanPath = sanitizeRelativePath(relativePath);

    if (isSupabaseConfigured()) {
      const client = this.getSupabaseClient();
      const { error } = await client.storage
        .from(this.bucket)
        .upload(cleanPath, data, { contentType, upsert: true });
      if (error) {
        throw new Error(`Supabase storage upload failed: ${error.message}`);
      }
      return cleanPath;
    }

    const baseDir = getStorageDir();
    const targetPath = path.resolve(baseDir, cleanPath);
    if (!targetPath.startsWith(baseDir)) {
      throw new Error("Path traversal blocked");
    }
    fs.mkdirSync(path.dirname(targetPath), { recursive: true });
    fs.writeFileSync(targetPath, data);
    return cleanPath;
  }

  async readBuffer(relativePath: string): Promise<Buffer | null> {
    const cleanPath = sanitizeRelativePath(relativePath);

    if (isSupabaseConfigured()) {
      const client = this.getSupabaseClient();
      const { data, error } = await client.storage.from(this.bucket).download(cleanPath);
      if (error || !data) return null;
      const arr = await data.arrayBuffer();
      return Buffer.from(arr);
    }

    const baseDir = getStorageDir();
    const targetPath = path.resolve(baseDir, cleanPath);
    if (!targetPath.startsWith(baseDir) || !fs.existsSync(targetPath)) {
      return null;
    }
    return fs.readFileSync(targetPath);
  }

  async deleteFile(relativePath: string): Promise<void> {
    const cleanPath = sanitizeRelativePath(relativePath);

    if (isSupabaseConfigured()) {
      const client = this.getSupabaseClient();
      await client.storage.from(this.bucket).remove([cleanPath]);
      return;
    }

    const baseDir = getStorageDir();
    const targetPath = path.resolve(baseDir, cleanPath);
    if (targetPath.startsWith(baseDir) && fs.existsSync(targetPath)) {
      fs.unlinkSync(targetPath);
    }
  }
}

export const storageService = new StorageService();
