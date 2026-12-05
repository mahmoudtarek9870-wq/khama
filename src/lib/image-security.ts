export type RasterImageKind = "png" | "jpeg" | "webp";

export interface SanitizedImageResult {
  buffer: Buffer;
  width: number;
  height: number;
  kind: RasterImageKind;
  strippedBytes: number;
}

export class UnsafeImageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "UnsafeImageError";
  }
}

const MAX_DIMENSION = 10000;
const PNG_SIGNATURE = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
const PNG_SAFE_ANCILLARY_CHUNKS = new Set([
  "tRNS",
  "gAMA",
  "cHRM",
  "sRGB",
  "pHYs",
  "bKGD",
]);

function validateDimensions(width: number, height: number): void {
  if (
    !Number.isInteger(width) ||
    !Number.isInteger(height) ||
    width < 1 ||
    height < 1 ||
    width > MAX_DIMENSION ||
    height > MAX_DIMENSION
  ) {
    throw new UnsafeImageError(
      `Invalid image dimensions (${width}x${height}).`,
    );
  }
}

function sanitizePng(buffer: Buffer): SanitizedImageResult {
  if (
    buffer.length < 24 ||
    !buffer.subarray(0, 8).equals(PNG_SIGNATURE)
  ) {
    throw new UnsafeImageError("Invalid PNG header signature.");
  }

  const keptChunks: Buffer[] = [PNG_SIGNATURE];
  let offset = 8;
  let width = 0;
  let height = 0;
  let hasIhdr = false;
  let hasIdat = false;
  let hasIend = false;

  while (offset + 12 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    if (length > 0x7fffffff || offset + 12 + length > buffer.length) {
      throw new UnsafeImageError("Corrupted or truncated PNG chunk.");
    }

    const chunkType = buffer.subarray(offset + 4, offset + 8).toString("ascii");
    if (!/^[A-Za-z]{4}$/.test(chunkType)) {
      throw new UnsafeImageError("Invalid PNG chunk type.");
    }

    const totalChunkLen = 12 + length;
    const rawChunk = buffer.subarray(offset, offset + totalChunkLen);
    const dataStart = offset + 8;

    if (!hasIhdr) {
      if (chunkType !== "IHDR" || length !== 13) {
        throw new UnsafeImageError("PNG must start with a valid IHDR chunk.");
      }
      width = buffer.readUInt32BE(dataStart);
      height = buffer.readUInt32BE(dataStart + 4);
      validateDimensions(width, height);
      hasIhdr = true;
      keptChunks.push(rawChunk);
    } else if (chunkType === "IEND") {
      if (length !== 0) {
        throw new UnsafeImageError("Invalid PNG IEND chunk.");
      }
      keptChunks.push(rawChunk);
      hasIend = true;
      break;
    } else {
      const isCritical = chunkType.charCodeAt(0) < 97;
      if (chunkType === "IDAT") {
        hasIdat = true;
      }
      if (isCritical || PNG_SAFE_ANCILLARY_CHUNKS.has(chunkType)) {
        keptChunks.push(rawChunk);
      }
      // Ancillary metadata chunks (eXIf, tEXt, zTXt, iTXt, tIME, etc.) are dropped.
    }

    offset += totalChunkLen;
  }

  if (!hasIhdr || !hasIdat || !hasIend) {
    throw new UnsafeImageError("Incomplete or malformed PNG structure.");
  }

  const out = Buffer.concat(keptChunks);
  return {
    buffer: out,
    width,
    height,
    kind: "png",
    strippedBytes: Math.max(0, buffer.length - out.length),
  };
}

function isJpegSofMarker(marker: number): boolean {
  return (
    marker >= 0xc0 &&
    marker <= 0xcf &&
    marker !== 0xc4 &&
    marker !== 0xc8 &&
    marker !== 0xcc
  );
}

function sanitizeJpeg(buffer: Buffer): SanitizedImageResult {
  if (buffer.length < 4 || buffer[0] !== 0xff || buffer[1] !== 0xd8) {
    throw new UnsafeImageError("Invalid JPEG header.");
  }

  const parts: Buffer[] = [Buffer.from([0xff, 0xd8])];
  let offset = 2;
  let width = 0;
  let height = 0;
  let hasSof = false;
  let hasSos = false;
  let hasEoi = false;

  while (offset < buffer.length) {
    if (buffer[offset] !== 0xff) {
      throw new UnsafeImageError("Unexpected byte stream while parsing JPEG markers.");
    }
    while (offset < buffer.length && buffer[offset] === 0xff) {
      offset += 1;
    }
    if (offset >= buffer.length) {
      throw new UnsafeImageError("Truncated JPEG marker.");
    }

    const marker = buffer[offset];
    offset += 1;

    if (marker === 0xd9) {
      parts.push(Buffer.from([0xff, 0xd9]));
      hasEoi = true;
      break;
    }

    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      parts.push(Buffer.from([0xff, marker]));
      continue;
    }

    if (marker === 0xd8) {
      throw new UnsafeImageError("Nested SOI marker is not permitted in JPEG.");
    }

    if (offset + 2 > buffer.length) {
      throw new UnsafeImageError("Truncated JPEG segment length.");
    }
    const segLen = buffer.readUInt16BE(offset);
    if (segLen < 2 || offset + segLen > buffer.length) {
      throw new UnsafeImageError("Invalid JPEG segment length.");
    }

    const segmentData = buffer.subarray(offset + 2, offset + segLen);
    const rawSegment = Buffer.concat([
      Buffer.from([0xff, marker]),
      buffer.subarray(offset, offset + segLen),
    ]);
    offset += segLen;

    if (isJpegSofMarker(marker)) {
      if (segmentData.length < 5) {
        throw new UnsafeImageError("Malformed JPEG SOF frame header.");
      }
      height = segmentData.readUInt16BE(1);
      width = segmentData.readUInt16BE(3);
      validateDimensions(width, height);
      hasSof = true;
      parts.push(rawSegment);
      continue;
    }

    if (marker === 0xda) {
      // Start of Scan: copy compressed scan until next non-RST/non-stuffed marker.
      hasSos = true;
      parts.push(rawSegment);
      const scanStart = offset;
      let hitEnd = false;
      while (offset < buffer.length) {
        if (buffer[offset] !== 0xff) {
          offset += 1;
          continue;
        }
        // Handle consecutive 0xFF padding before marker
        let markerIdx = offset + 1;
        while (markerIdx < buffer.length && buffer[markerIdx] === 0xff) {
          markerIdx += 1;
        }
        if (markerIdx >= buffer.length) {
          throw new UnsafeImageError("Truncated JPEG scan stream.");
        }
        const nextByte = buffer[markerIdx];
        if (nextByte === 0x00 || (nextByte >= 0xd0 && nextByte <= 0xd7)) {
          offset = markerIdx + 1;
          continue;
        }
        // Reached a real marker cleanly; commit scan data before `offset`
        parts.push(buffer.subarray(scanStart, offset));
        hitEnd = true;
        break;
      }
      if (!hitEnd) {
        throw new UnsafeImageError("JPEG scan stream missing EOI marker.");
      }
      continue;
    }

    // Drop APP1..APP13, APP15 (EXIF/XMP/IPTC/GPS) and COM (0xFE) comments cleanly.
    const isDroppedMetadata =
      (marker >= 0xe1 && marker <= 0xed) ||
      marker === 0xef ||
      marker === 0xfe;

    if (!isDroppedMetadata) {
      parts.push(rawSegment);
    }
  }

  if (!hasSof || !hasSos || !hasEoi) {
    throw new UnsafeImageError("Incomplete or invalid JPEG image.");
  }

  const out = Buffer.concat(parts);
  return {
    buffer: out,
    width,
    height,
    kind: "jpeg",
    strippedBytes: Math.max(0, buffer.length - out.length),
  };
}

function sanitizeWebp(buffer: Buffer): SanitizedImageResult {
  if (
    buffer.length < 20 ||
    buffer.subarray(0, 4).toString("ascii") !== "RIFF" ||
    buffer.subarray(8, 12).toString("ascii") !== "WEBP"
  ) {
    throw new UnsafeImageError("Invalid WEBP RIFF header.");
  }

  const declaredSize = buffer.readUInt32LE(4);
  if (declaredSize < 12 || 8 + declaredSize > buffer.length) {
    throw new UnsafeImageError("Corrupted or truncated WEBP container.");
  }

  const riffEnd = 8 + declaredSize;
  let offset = 12;
  let width = 0;
  let height = 0;
  let hasImageChunk = false;
  const keptChunks: Buffer[] = [];

  while (offset + 8 <= riffEnd) {
    const fourCC = buffer.subarray(offset, offset + 4).toString("ascii");
    const chunkSize = buffer.readUInt32LE(offset + 4);
    const paddedLen = chunkSize + (chunkSize % 2);
    if (offset + 8 + chunkSize > riffEnd) {
      throw new UnsafeImageError("Corrupted or truncated WEBP subchunk.");
    }

    const payloadStart = offset + 8;
    const payload = buffer.subarray(payloadStart, payloadStart + chunkSize);

    if (fourCC === "EXIF" || fourCC === "XMP ") {
      // Strip EXIF and XMP metadata chunks cleanly
      offset += 8 + paddedLen;
      continue;
    }

    if (fourCC === "VP8 ") {
      if (
        payload.length < 10 ||
        payload[3] !== 0x9d ||
        payload[4] !== 0x01 ||
        payload[5] !== 0x2a
      ) {
        throw new UnsafeImageError("Malformed WEBP VP8 bitstream.");
      }
      width = payload.readUInt16LE(6) & 0x3fff;
      height = payload.readUInt16LE(8) & 0x3fff;
      validateDimensions(width, height);
      hasImageChunk = true;
    } else if (fourCC === "VP8L") {
      if (payload.length < 5 || payload[0] !== 0x2f) {
        throw new UnsafeImageError("Malformed WEBP VP8L bitstream.");
      }
      const bits = payload.readUInt32LE(1);
      width = (bits & 0x3fff) + 1;
      height = ((bits >> 14) & 0x3fff) + 1;
      validateDimensions(width, height);
      hasImageChunk = true;
    } else if (fourCC === "VP8X") {
      if (payload.length < 10) {
        throw new UnsafeImageError("Malformed WEBP VP8X header.");
      }
      width = 1 + payload[4] + (payload[5] << 8) + (payload[6] << 16);
      height = 1 + payload[7] + (payload[8] << 8) + (payload[9] << 16);
      validateDimensions(width, height);
      hasImageChunk = true;

      // Clear EXIF (0x08) and XMP (0x04) feature flags since those chunks are removed
      const vp8xCopy = Buffer.from(
        buffer.subarray(offset, Math.min(riffEnd, offset + 8 + paddedLen)),
      );
      vp8xCopy[8] = vp8xCopy[8] & ~0x0c;
      keptChunks.push(vp8xCopy);
      offset += 8 + paddedLen;
      continue;
    } else if (fourCC === "ANMF") {
      hasImageChunk = true;
    }

    const sliceEnd = offset + 8 + paddedLen;
    if (sliceEnd <= riffEnd) {
      keptChunks.push(buffer.subarray(offset, sliceEnd));
    } else {
      keptChunks.push(
        Buffer.concat([
          buffer.subarray(offset, offset + 8 + chunkSize),
          Buffer.from([0x00]),
        ]),
      );
    }
    offset += 8 + paddedLen;
  }

  if (!hasImageChunk || width < 1 || height < 1) {
    throw new UnsafeImageError("WEBP missing valid frame dimensions.");
  }

  const body = Buffer.concat(keptChunks);
  const header = Buffer.alloc(12);
  header.write("RIFF", 0, "ascii");
  header.writeUInt32LE(4 + body.length, 4);
  header.write("WEBP", 8, "ascii");

  const out = Buffer.concat([header, body]);
  return {
    buffer: out,
    width,
    height,
    kind: "webp",
    strippedBytes: Math.max(0, buffer.length - out.length),
  };
}

export function inspectAndSanitizeRasterImage(
  buffer: Buffer,
  kind: RasterImageKind,
): SanitizedImageResult {
  if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
    throw new UnsafeImageError("Empty image buffer.");
  }

  // Reject XML/SVG text payloads hidden in head bytes before binary checks
  const headText = buffer
    .subarray(0, Math.min(256, buffer.length))
    .toString("utf8")
    .trimStart()
    .toLowerCase();
  if (
    headText.startsWith("<svg") ||
    headText.startsWith("<?xml") ||
    headText.startsWith("<html") ||
    headText.startsWith("<script")
  ) {
    throw new UnsafeImageError("SVG or scriptable XML payloads are forbidden.");
  }

  if (kind === "png") return sanitizePng(buffer);
  if (kind === "jpeg") return sanitizeJpeg(buffer);
  return sanitizeWebp(buffer);
}
