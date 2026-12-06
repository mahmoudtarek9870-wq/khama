import fs from "node:fs/promises";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export type StorageDriver = "supabase" | "local";
export type PrivateObjectNamespace = "kyc" | "receipts";

const DEFAULT_PUBLIC_BUCKET = "mersal-public";
const DEFAULT_PRIVATE_BUCKET = "mersal-private";

const PRIVATE_DIRS: Record<PrivateObjectNamespace, string> = {
  kyc: path.resolve(process.cwd(), "storage", "private-kyc"),
  receipts: path.resolve(process.cwd(), "storage", "private-receipts"),
};

const PUBLIC_UPLOADS_DIR = path.resolve(process.cwd(), "public", "uploads");

let cachedSupabaseClient: SupabaseClient | null = null;
let cachedConfigKey = "";

export function assertSingleSegmentKey(rawKey: string): string {
  const key = rawKey.trim();
  if (
    !key ||
    key.includes("..") ||
    key.includes("/") ||
    key.includes("\\") ||
    key.includes("\0") ||
    path.posix.basename(key) !== key
  ) {
    throw new Error("Invalid storage object key");
  }
  return key;
}

export function resolveStorageConfig(): {
  driver: StorageDriver;
  supabaseUrl: string;
  supabaseServiceRoleKey: string;
  publicBucket: string;
  privateBucket: string;
} {
  const rawDriver = process.env.STORAGE_DRIVER?.trim().toLowerCase();
  const supabaseUrl = process.env.SUPABASE_URL?.trim() ?? "";
  const supabaseServiceRoleKey =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  const publicBucket =
    process.env.SUPABASE_PUBLIC_BUCKET?.trim() || DEFAULT_PUBLIC_BUCKET;
  const privateBucket =
    process.env.SUPABASE_PRIVATE_BUCKET?.trim() || DEFAULT_PRIVATE_BUCKET;

  const hasSupabaseCreds = Boolean(supabaseUrl && supabaseServiceRoleKey);
  const isVercelProd =
    process.env.VERCEL === "1" && process.env.NODE_ENV === "production";

  let driver: StorageDriver;
  if (rawDriver === "supabase") {
    if (!hasSupabaseCreds) {
      throw new Error(
        "STORAGE_DRIVER=supabase requires SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY"
      );
    }
    driver = "supabase";
  } else if (rawDriver === "local") {
    if (isVercelProd) {
      throw new Error(
        "STORAGE_DRIVER=local cannot be used on Vercel production serverless filesystem"
      );
    }
    driver = "local";
  } else if (hasSupabaseCreds) {
    driver = "supabase";
  } else if (isVercelProd) {
    throw new Error(
      "SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY are required in Vercel production"
    );
  } else {
    driver = "local";
  }

  return {
    driver,
    supabaseUrl,
    supabaseServiceRoleKey,
    publicBucket,
    privateBucket,
  };
}

function getSupabaseServerClient(
  supabaseUrl: string,
  supabaseServiceRoleKey: string
): SupabaseClient {
  const configKey = `${supabaseUrl}::${supabaseServiceRoleKey}`;
  if (!cachedSupabaseClient || cachedConfigKey !== configKey) {
    cachedSupabaseClient = createClient(supabaseUrl, supabaseServiceRoleKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
    cachedConfigKey = configKey;
  }
  return cachedSupabaseClient;
}

export function getPrivateLocalRoot(namespace: PrivateObjectNamespace): string {
  return PRIVATE_DIRS[namespace];
}

export async function uploadPublicAsset(params: {
  objectKey: string;
  buffer: Buffer;
  contentType?: string;
  cacheControl?: string;
}): Promise<{ url: string; key: string; driver: StorageDriver }> {
  const key = assertSingleSegmentKey(params.objectKey);
  const contentType = params.contentType ?? "image/webp";
  const cacheControl = params.cacheControl ?? "31536000";
  const cfg = resolveStorageConfig();

  if (cfg.driver === "supabase") {
    const supabase = getSupabaseServerClient(
      cfg.supabaseUrl,
      cfg.supabaseServiceRoleKey
    );
    const { error } = await supabase.storage
      .from(cfg.publicBucket)
      .upload(key, params.buffer, {
        contentType,
        cacheControl,
        upsert: false,
      });

    if (error) {
      throw new Error(`Supabase public upload failed: ${error.message}`);
    }

    const { data } = supabase.storage.from(cfg.publicBucket).getPublicUrl(key);
    if (!data?.publicUrl) {
      throw new Error("Supabase public URL resolution failed");
    }

    return {
      url: data.publicUrl,
      key,
      driver: "supabase",
    };
  }

  await fs.mkdir(/*turbopackIgnore: true*/ PUBLIC_UPLOADS_DIR, { recursive: true });
  const targetPath = path.resolve(PUBLIC_UPLOADS_DIR, key);
  if (!targetPath.startsWith(`${PUBLIC_UPLOADS_DIR}${path.sep}`)) {
    throw new Error("Invalid public asset local path");
  }
  await fs.writeFile(/*turbopackIgnore: true*/ targetPath, params.buffer);

  return {
    url: `/uploads/${key}`,
    key,
    driver: "local",
  };
}

export async function uploadPrivateObject(params: {
  namespace: PrivateObjectNamespace;
  key: string;
  buffer: Buffer;
  contentType: string;
  metadata?: Record<string, unknown>;
}): Promise<{ key: string; driver: StorageDriver }> {
  const key = assertSingleSegmentKey(params.key);
  const cfg = resolveStorageConfig();
  const objectPath = `${params.namespace}/${key}`;

  if (cfg.driver === "supabase") {
    const supabase = getSupabaseServerClient(
      cfg.supabaseUrl,
      cfg.supabaseServiceRoleKey
    );
    const { error } = await supabase.storage
      .from(cfg.privateBucket)
      .upload(objectPath, params.buffer, {
        contentType: params.contentType,
        cacheControl: "no-store",
        upsert: false,
      });

    if (error) {
      throw new Error(`Supabase private upload failed: ${error.message}`);
    }

    if (params.metadata) {
      const { error: metaErr } = await supabase.storage
        .from(cfg.privateBucket)
        .upload(
          `${objectPath}.meta.json`,
          Buffer.from(JSON.stringify(params.metadata), "utf8"),
          {
            contentType: "application/json",
            cacheControl: "no-store",
            upsert: true,
          }
        );
      if (metaErr) {
        throw new Error(`Supabase private metadata failed: ${metaErr.message}`);
      }
    }

    return { key, driver: "supabase" };
  }

  const localRoot = PRIVATE_DIRS[params.namespace];
  await fs.mkdir(/*turbopackIgnore: true*/ localRoot, { recursive: true });
  const fullPath = path.resolve(localRoot, key);
  if (!fullPath.startsWith(`${localRoot}${path.sep}`)) {
    throw new Error("Invalid private local storage path");
  }

  await fs.writeFile(/*turbopackIgnore: true*/ fullPath, params.buffer);
  if (params.metadata) {
    await fs.writeFile(
      /*turbopackIgnore: true*/ `${fullPath}.meta.json`,
      JSON.stringify(params.metadata),
      "utf8"
    );
  }

  return { key, driver: "local" };
}

export async function downloadPrivateObject(params: {
  namespace: PrivateObjectNamespace;
  key: string;
}): Promise<Buffer | null> {
  const key = assertSingleSegmentKey(params.key);
  const cfg = resolveStorageConfig();

  if (cfg.driver === "supabase") {
    const supabase = getSupabaseServerClient(
      cfg.supabaseUrl,
      cfg.supabaseServiceRoleKey
    );
    const { data, error } = await supabase.storage
      .from(cfg.privateBucket)
      .download(`${params.namespace}/${key}`);
    if (error || !data) {
      return null;
    }
    return Buffer.from(await data.arrayBuffer());
  }

  const localRoot = PRIVATE_DIRS[params.namespace];
  const fullPath = path.resolve(localRoot, key);
  if (!fullPath.startsWith(`${localRoot}${path.sep}`)) {
    return null;
  }

  try {
    return await fs.readFile(/*turbopackIgnore: true*/ fullPath);
  } catch {
    return null;
  }
}

export async function readPrivateObjectMetadata<
  T extends Record<string, unknown> = Record<string, unknown>,
>(params: {
  namespace: PrivateObjectNamespace;
  key: string;
}): Promise<T | null> {
  const key = assertSingleSegmentKey(params.key);
  const cfg = resolveStorageConfig();

  if (cfg.driver === "supabase") {
    const supabase = getSupabaseServerClient(
      cfg.supabaseUrl,
      cfg.supabaseServiceRoleKey
    );
    const { data, error } = await supabase.storage
      .from(cfg.privateBucket)
      .download(`${params.namespace}/${key}.meta.json`);
    if (error || !data) {
      return null;
    }
    try {
      const raw = await data.text();
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  }

  const localRoot = PRIVATE_DIRS[params.namespace];
  const metaPath = path.resolve(localRoot, `${key}.meta.json`);
  if (!metaPath.startsWith(`${localRoot}${path.sep}`)) {
    return null;
  }

  try {
    const raw = await fs.readFile(/*turbopackIgnore: true*/ metaPath, "utf8");
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}
