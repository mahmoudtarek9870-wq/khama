import crypto from "node:crypto";
import { getSessionSecret } from "@/lib/auth";

const BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
const BACKUP_CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

export function base32Encode(buffer: Buffer): string {
  let bits = 0;
  let value = 0;
  let output = "";
  for (const byte of buffer) {
    value = (value << 8) | byte;
    bits += 8;
    while (bits >= 5) {
      output += BASE32_ALPHABET[(value >>> (bits - 5)) & 31];
      bits -= 5;
    }
  }
  if (bits > 0) {
    output += BASE32_ALPHABET[(value << (5 - bits)) & 31];
  }
  return output;
}

export function base32Decode(encoded: string): Buffer {
  const clean = encoded.toUpperCase().replace(/[^A-Z2-7]/g, "");
  let bits = 0;
  let value = 0;
  const bytes: number[] = [];
  for (const ch of clean) {
    const idx = BASE32_ALPHABET.indexOf(ch);
    if (idx < 0) continue;
    value = (value << 5) | idx;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function getTotpAesKey(): Buffer {
  const specific = process.env.TOTP_ENCRYPTION_KEY?.trim();
  const material =
    specific && specific.length >= 24 ? specific : getSessionSecret();
  return crypto
    .createHash("sha256")
    .update(`mersal-totp-aes-gcm-v1:${material}`)
    .digest();
}

export function encryptTotpSecret(secretBase32: string): string {
  const key = getTotpAesKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const encrypted = Buffer.concat([
    cipher.update(secretBase32, "utf8"),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();
  return `v1:${iv.toString("hex")}:${tag.toString("hex")}:${encrypted.toString("hex")}`;
}

export function decryptTotpSecret(encryptedPayload: string): string {
  const parts = encryptedPayload.split(":");
  if (parts.length !== 4 || parts[0] !== "v1") {
    throw new Error("Invalid encrypted TOTP secret payload");
  }
  const [, ivHex, tagHex, dataHex] = parts;
  if (!ivHex || !tagHex || !dataHex) {
    throw new Error("Malformed encrypted TOTP secret");
  }
  const key = getTotpAesKey();
  const iv = Buffer.from(ivHex, "hex");
  const tag = Buffer.from(tagHex, "hex");
  const data = Buffer.from(dataHex, "hex");
  const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}

export function generateTotpSecret(): string {
  return base32Encode(crypto.randomBytes(20));
}

export function generateTotpCode(
  secretBase32: string,
  timestampMs = Date.now(),
  stepSeconds = 30,
  digits = 6
): string {
  const key = base32Decode(secretBase32);
  const counter = Math.floor(timestampMs / 1000 / stepSeconds);
  const counterBuf = Buffer.alloc(8);
  counterBuf.writeBigUInt64BE(BigInt(counter));

  const hmac = crypto.createHmac("sha1", key).update(counterBuf).digest();
  const offset = hmac[hmac.length - 1]! & 0x0f;
  const binCode =
    ((hmac[offset]! & 0x7f) << 24) |
    ((hmac[offset + 1]! & 0xff) << 16) |
    ((hmac[offset + 2]! & 0xff) << 8) |
    (hmac[offset + 3]! & 0xff);

  return String(binCode % 10 ** digits).padStart(digits, "0");
}

export function verifyTotpCode(
  secretBase32: string,
  submittedCode: string,
  timestampMs = Date.now(),
  window = 1
): boolean {
  const clean = submittedCode.replace(/\s+/g, "").trim();
  if (!/^\d{6}$/.test(clean)) return false;

  const submittedBuf = Buffer.from(clean);
  let matched = false;
  for (let drift = -window; drift <= window; drift += 1) {
    const candidate = generateTotpCode(
      secretBase32,
      timestampMs + drift * 30_000
    );
    const candBuf = Buffer.from(candidate);
    if (
      candBuf.length === submittedBuf.length &&
      crypto.timingSafeEqual(candBuf, submittedBuf)
    ) {
      matched = true;
    }
  }
  return matched;
}

export function buildOtpAuthUri(params: {
  email: string;
  secretBase32: string;
  issuer?: string;
}): string {
  const issuer = params.issuer ?? "MERSAL";
  const label = encodeURIComponent(`${issuer}:${params.email}`);
  return `otpauth://totp/${label}?secret=${encodeURIComponent(
    params.secretBase32
  )}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=6&period=30`;
}

export function hashBackupCode(rawCode: string): string {
  const normalized = rawCode.toUpperCase().replace(/[^A-Z0-9]/g, "");
  return crypto.createHash("sha256").update(normalized).digest("hex");
}

export function generateBackupCodes(count = 8): {
  plaintextCodes: string[];
  hashesJson: string;
} {
  const plaintextCodes: string[] = [];
  const hashes: string[] = [];

  for (let i = 0; i < count; i += 1) {
    let raw = "";
    for (let j = 0; j < 8; j += 1) {
      raw += BACKUP_CODE_CHARS[crypto.randomInt(0, BACKUP_CODE_CHARS.length)];
    }
    const formatted = `${raw.slice(0, 4)}-${raw.slice(4)}`;
    plaintextCodes.push(formatted);
    hashes.push(hashBackupCode(formatted));
  }

  return {
    plaintextCodes,
    hashesJson: JSON.stringify(hashes),
  };
}

export function consumeBackupCode(
  submittedCode: string,
  hashesJson: string | null
): { valid: boolean; remainingJson: string | null } {
  if (!hashesJson) return { valid: false, remainingJson: hashesJson };
  const clean = submittedCode.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (clean.length < 6) {
    return { valid: false, remainingJson: hashesJson };
  }

  let hashes: unknown;
  try {
    hashes = JSON.parse(hashesJson);
  } catch {
    return { valid: false, remainingJson: hashesJson };
  }
  if (!Array.isArray(hashes)) {
    return { valid: false, remainingJson: hashesJson };
  }

  const targetHashBuf = Buffer.from(hashBackupCode(clean));
  let matchedIndex = -1;
  hashes.forEach((entry, idx) => {
    if (typeof entry !== "string") return;
    const entryBuf = Buffer.from(entry);
    if (
      entryBuf.length === targetHashBuf.length &&
      crypto.timingSafeEqual(entryBuf, targetHashBuf) &&
      matchedIndex === -1
    ) {
      matchedIndex = idx;
    }
  });

  if (matchedIndex === -1) {
    return { valid: false, remainingJson: hashesJson };
  }

  const next = hashes.filter((_, idx) => idx !== matchedIndex);
  return {
    valid: true,
    remainingJson: JSON.stringify(next),
  };
}

// ---------------------------------------------------------------------------
// Compact Pure-TS QR Code Encoder (Byte Mode, ECC Level L, Versions 1..10)
// Emits a local data:image/svg+xml;base64 URI so CSP never needs external img hosts.
// ---------------------------------------------------------------------------

const QR_VERSION_CAPACITY_L = [
  0, 17, 32, 53, 78, 106, 134, 154, 192, 230, 271,
];
const QR_TOTAL_DATA_CODEWORDS_L = [
  0, 19, 34, 55, 80, 108, 136, 156, 194, 232, 274,
];
const QR_EC_CODEWORDS_PER_BLOCK_L = [
  0, 7, 10, 15, 20, 26, 18, 20, 24, 30, 18,
];
const QR_NUM_BLOCKS_GROUP1_L = [0, 1, 1, 1, 1, 1, 2, 2, 2, 2, 2];
const QR_NUM_BLOCKS_GROUP2_L = [0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 2];
const QR_ALIGNMENT_CENTERS: number[][] = [
  [],
  [],
  [6, 18],
  [6, 22],
  [6, 26],
  [6, 30],
  [6, 34],
  [6, 22, 38],
  [6, 24, 42],
  [6, 26, 46],
  [6, 28, 50],
];

const GF_EXP = new Uint8Array(512);
const GF_LOG = new Uint8Array(256);
(() => {
  let x = 1;
  for (let i = 0; i < 255; i += 1) {
    GF_EXP[i] = x;
    GF_LOG[x] = i;
    x <<= 1;
    if (x & 0x100) x ^= 0x11d;
  }
  for (let i = 255; i < 512; i += 1) {
    GF_EXP[i] = GF_EXP[i - 255]!;
  }
})();

function gfMul(a: number, b: number): number {
  if (a === 0 || b === 0) return 0;
  return GF_EXP[GF_LOG[a]! + GF_LOG[b]!]!;
}

function rsGeneratorPoly(degree: number): number[] {
  let poly = [1];
  for (let i = 0; i < degree; i += 1) {
    const next = new Array<number>(poly.length + 1).fill(0);
    const factor = GF_EXP[i]!;
    for (let j = 0; j < poly.length; j += 1) {
      next[j]! ^= poly[j]!;
      next[j + 1]! ^= gfMul(poly[j]!, factor);
    }
    poly = next;
  }
  return poly;
}

function rsRemainder(data: number[], ecLen: number): number[] {
  const gen = rsGeneratorPoly(ecLen);
  const res = new Array<number>(data.length + ecLen).fill(0);
  for (let i = 0; i < data.length; i += 1) {
    res[i] = data[i]!;
  }
  for (let i = 0; i < data.length; i += 1) {
    const coef = res[i]!;
    if (coef !== 0) {
      for (let j = 0; j < gen.length; j += 1) {
        res[i + j]! ^= gfMul(gen[j]!, coef);
      }
    }
  }
  return res.slice(data.length);
}

function encodeQrMatrix(payload: string): boolean[][] {
  const bytes = Array.from(Buffer.from(payload, "utf8"));
  let version = 1;
  while (
    version <= 10 &&
    bytes.length > QR_VERSION_CAPACITY_L[version]!
  ) {
    version += 1;
  }
  if (version > 10) {
    throw new Error("Payload too large for local QR generator");
  }

  const totalDataCw = QR_TOTAL_DATA_CODEWORDS_L[version]!;
  const bits: number[] = [];
  const pushBits = (val: number, len: number) => {
    for (let i = len - 1; i >= 0; i -= 1) {
      bits.push((val >>> i) & 1);
    }
  };

  // Mode indicator 0100 (Byte), count 8 bits (v1..v9) / 16 bits (v10)
  pushBits(0b0100, 4);
  pushBits(bytes.length, version >= 10 ? 16 : 8);
  for (const b of bytes) pushBits(b, 8);

  const maxBits = totalDataCw * 8;
  const terminatorLen = Math.min(4, maxBits - bits.length);
  pushBits(0, terminatorLen);
  while (bits.length % 8 !== 0) bits.push(0);

  const dataCodewords: number[] = [];
  for (let i = 0; i < bits.length; i += 8) {
    let cw = 0;
    for (let j = 0; j < 8; j += 1) {
      cw = (cw << 1) | (bits[i + j] ?? 0);
    }
    dataCodewords.push(cw);
  }
  const padBytes = [0xec, 0x11];
  let padIdx = 0;
  while (dataCodewords.length < totalDataCw) {
    dataCodewords.push(padBytes[padIdx % 2]!);
    padIdx += 1;
  }

  // Split blocks & compute RS ECC
  const g1Count = QR_NUM_BLOCKS_GROUP1_L[version]!;
  const g2Count = QR_NUM_BLOCKS_GROUP2_L[version]!;
  const totalBlocks = g1Count + g2Count;
  const g1Len = Math.floor(totalDataCw / totalBlocks);
  const g2Len = g1Len + (g2Count > 0 ? 1 : 0);
  const ecLen = QR_EC_CODEWORDS_PER_BLOCK_L[version]!;

  const dataBlocks: number[][] = [];
  const ecBlocks: number[][] = [];
  let cursor = 0;
  for (let b = 0; b < totalBlocks; b += 1) {
    const len = b < g1Count ? g1Len : g2Len;
    const slice = dataCodewords.slice(cursor, cursor + len);
    cursor += len;
    dataBlocks.push(slice);
    ecBlocks.push(rsRemainder(slice, ecLen));
  }

  const interleaved: number[] = [];
  const maxDataLen = Math.max(g1Len, g2Len);
  for (let i = 0; i < maxDataLen; i += 1) {
    for (const blk of dataBlocks) {
      if (i < blk.length) interleaved.push(blk[i]!);
    }
  }
  for (let i = 0; i < ecLen; i += 1) {
    for (const blk of ecBlocks) {
      interleaved.push(blk[i]!);
    }
  }

  const bitStream: number[] = [];
  for (const cw of interleaved) {
    for (let b = 7; b >= 0; b -= 1) {
      bitStream.push((cw >>> b) & 1);
    }
  }

  const size = version * 4 + 17;
  const grid = Array.from({ length: size }, () =>
    new Array<boolean>(size).fill(false)
  );
  const isFunc = Array.from({ length: size }, () =>
    new Array<boolean>(size).fill(false)
  );

  const setModule = (r: number, c: number, val: boolean, fn = true) => {
    if (r < 0 || c < 0 || r >= size || c >= size) return;
    grid[r]![c] = val;
    if (fn) isFunc[r]![c] = true;
  };

  const drawFinder = (topR: number, leftC: number) => {
    for (let dr = -1; dr <= 7; dr += 1) {
      for (let dc = -1; dc <= 7; dc += 1) {
        const r = topR + dr;
        const c = leftC + dc;
        if (r < 0 || c < 0 || r >= size || c >= size) continue;
        const inside = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
        const border =
          dr === 0 || dr === 6 || dc === 0 || dc === 6;
        const center = dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4;
        setModule(r, c, inside && (border || center), true);
      }
    }
  };

  drawFinder(0, 0);
  drawFinder(0, size - 7);
  drawFinder(size - 7, 0);

  // Alignment patterns
  const centers = QR_ALIGNMENT_CENTERS[version] ?? [];
  for (const cr of centers) {
    for (const cc of centers) {
      if (isFunc[cr]![cc]) continue;
      for (let dr = -2; dr <= 2; dr += 1) {
        for (let dc = -2; dc <= 2; dc += 1) {
          const dist = Math.max(Math.abs(dr), Math.abs(dc));
          setModule(cr + dr, cc + dc, dist !== 1, true);
        }
      }
    }
  }

  // Timing patterns
  for (let i = 8; i < size - 8; i += 1) {
    if (!isFunc[6]![i]) setModule(6, i, i % 2 === 0, true);
    if (!isFunc[i]![6]) setModule(i, 6, i % 2 === 0, true);
  }

  // Dark module & reserve format info areas
  setModule(size - 8, 8, true, true);
  for (let i = 0; i < 9; i += 1) {
    if (!isFunc[8]![i]) setModule(8, i, false, true);
    if (!isFunc[i]![8]) setModule(i, 8, false, true);
  }
  for (let i = size - 8; i < size; i += 1) {
    if (!isFunc[8]![i]) setModule(8, i, false, true);
    if (!isFunc[i]![8]) setModule(i, 8, false, true);
  }

  // Place data bits in zig-zag columns using Mask Pattern 0 ((r + c) % 2 === 0)
  let bitIdx = 0;
  let upward = true;
  for (let rightCol = size - 1; rightCol >= 1; rightCol -= 2) {
    if (rightCol === 6) rightCol -= 1;
    for (let step = 0; step < size; step += 1) {
      const r = upward ? size - 1 - step : step;
      for (const dc of [0, -1]) {
        const c = rightCol + dc;
        if (!isFunc[r]![c]) {
          const bit = bitIdx < bitStream.length ? bitStream[bitIdx]! : 0;
          bitIdx += 1;
          const masked = ((r + c) % 2 === 0 ? 1 : 0) ^ bit;
          grid[r]![c] = masked === 1;
        }
      }
    }
    upward = !upward;
  }

  // Write Format Information for ECC Level L (01) + Mask 0 (000) -> BCH = 0x77c4 (MSB first: 111011111000100)
  const formatBits = [1, 1, 1, 0, 1, 1, 1, 1, 1, 0, 0, 0, 1, 0, 0];
  const fmtCoords1: Array<[number, number]> = [
    [8, 0], [8, 1], [8, 2], [8, 3], [8, 4], [8, 5], [8, 7], [8, 8],
    [7, 8], [5, 8], [4, 8], [3, 8], [2, 8], [1, 8], [0, 8],
  ];
  const fmtCoords2: Array<[number, number]> = [
    [size - 1, 8], [size - 2, 8], [size - 3, 8], [size - 4, 8], [size - 5, 8], [size - 6, 8], [size - 7, 8],
    [8, size - 8], [8, size - 7], [8, size - 6], [8, size - 5], [8, size - 4], [8, size - 3], [8, size - 2], [8, size - 1],
  ];
  for (let i = 0; i < 15; i += 1) {
    const bit = formatBits[i] === 1;
    const [r1, c1] = fmtCoords1[i]!;
    const [r2, c2] = fmtCoords2[i]!;
    grid[r1]![c1] = bit;
    grid[r2]![c2] = bit;
  }

  return grid;
}

export function generateQrSvgDataUrl(payload: string): string {
  const matrix = encodeQrMatrix(payload);
  const n = matrix.length;
  const pad = 4;
  const total = n + pad * 2;
  let path = "";
  for (let r = 0; r < n; r += 1) {
    for (let c = 0; c < n; c += 1) {
      if (matrix[r]![c]) {
        path += `M${c + pad},${r + pad}h1v1h-1z`;
      }
    }
  }
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" width="220" height="220" shape-rendering="crispEdges"><rect width="100%" height="100%" fill="#ffffff"/><path d="${path}" fill="#141414"/></svg>`;
  return `data:image/svg+xml;base64,${Buffer.from(svg, "utf8").toString("base64")}`;
}
