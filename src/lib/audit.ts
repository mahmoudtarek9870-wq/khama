import { prisma } from "@/lib/prisma";
import { getClientIp } from "@/lib/rate-limit";

const SENSITIVE_KEY_PATTERN =
  /password|secret|token|cookie|session|hash|authorization|card|cvv/i;
const MAX_METADATA_CHARS = 4000;

function redactMetadataValue(value: unknown, depth = 0): unknown {
  if (depth > 3) return "[TRUNCATED]";
  if (value === null || value === undefined) return value;
  if (typeof value === "string") {
    return value.length > 500 ? `${value.slice(0, 500)}...` : value;
  }
  if (typeof value === "number" || typeof value === "boolean") {
    return value;
  }
  if (Array.isArray(value)) {
    return value.slice(0, 25).map((item) => redactMetadataValue(item, depth + 1));
  }
  if (typeof value === "object") {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        out[key] = "[REDACTED]";
      } else {
        out[key] = redactMetadataValue(val, depth + 1);
      }
    }
    return out;
  }
  return String(value);
}

export function serializeAuditMetadata(
  metadata?: Record<string, unknown> | null,
): string | null {
  if (!metadata) return null;
  try {
    const sanitized = redactMetadataValue(metadata);
    const json = JSON.stringify(sanitized);
    if (!json || json === "{}") return null;
    return json.length > MAX_METADATA_CHARS
      ? `${json.slice(0, MAX_METADATA_CHARS - 3)}...`
      : json;
  } catch {
    return null;
  }
}

export interface RecordAuditLogInput {
  actorId?: string | null;
  actorRole?: string | null;
  action: string;
  targetType: string;
  targetId?: string | null;
  request?: Request;
  ipAddress?: string | null;
  userAgent?: string | null;
  metadata?: Record<string, unknown> | null;
}

export async function recordAuditLog(
  input: RecordAuditLogInput,
  db: { auditLog: typeof prisma.auditLog } = prisma,
): Promise<void> {
  const ipAddress =
    input.ipAddress ?? (input.request ? getClientIp(input.request) : null);
  const rawUa =
    input.userAgent ?? input.request?.headers.get("user-agent") ?? null;
  const userAgent = rawUa ? rawUa.slice(0, 300) : null;
  const metadataJson = serializeAuditMetadata(input.metadata);

  try {
    await db.auditLog.create({
      data: {
        actorId: input.actorId ?? null,
        actorRole: input.actorRole ?? null,
        action: input.action.slice(0, 100),
        targetType: input.targetType.slice(0, 60),
        targetId: input.targetId ? input.targetId.slice(0, 120) : null,
        ipAddress: ipAddress ? ipAddress.slice(0, 100) : null,
        userAgent,
        metadataJson,
      },
    });
  } catch (err) {
    console.warn(
      "[audit] Failed to write AuditLog:",
      err instanceof Error ? err.message : "unknown",
    );
  }
}
