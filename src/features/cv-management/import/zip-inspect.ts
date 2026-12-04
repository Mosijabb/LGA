// ---------------------------------------------------------------------------
// Minimal ZIP central-directory inspector (pure, no dependencies)
// ---------------------------------------------------------------------------
// DOCX files are ZIP archives. Before handing one to a parser we read only the
// central directory to (a) confirm it is a ZIP that contains the parts a Word
// document must have, and (b) reject decompression bombs by checking the
// *declared* uncompressed sizes and entry count. Nothing is decompressed here.
//
// ZIP64 archives are rejected: a legitimate CV never needs them, and their
// sizes are not readable from the classic directory.

export interface ZipInspectLimits {
  maxEntries: number;
  maxTotalUncompressedBytes: number;
  maxEntryUncompressedBytes: number;
}

export interface ZipEntryInfo {
  name: string;
  compressedSize: number;
  uncompressedSize: number;
}

export type ZipInspection =
  | { ok: true; entries: ZipEntryInfo[]; totalUncompressedBytes: number }
  | { ok: false; reason: "NOT_ZIP" | "CORRUPT" | "ZIP64" | "TOO_MANY_ENTRIES" | "TOO_LARGE" };

const EOCD_SIGNATURE = 0x06054b50;
const CENTRAL_SIGNATURE = 0x02014b50;
const EOCD_MIN_LENGTH = 22;
const MAX_COMMENT_LENGTH = 0xffff;

function findEndOfCentralDirectory(bytes: Buffer): number {
  const earliest = Math.max(0, bytes.length - EOCD_MIN_LENGTH - MAX_COMMENT_LENGTH);
  for (let i = bytes.length - EOCD_MIN_LENGTH; i >= earliest; i--) {
    if (bytes.readUInt32LE(i) === EOCD_SIGNATURE) return i;
  }
  return -1;
}

export function inspectZip(bytes: Buffer, limits: ZipInspectLimits): ZipInspection {
  if (bytes.length < EOCD_MIN_LENGTH || bytes.readUInt32LE(0) !== 0x04034b50) {
    return { ok: false, reason: "NOT_ZIP" };
  }
  const eocd = findEndOfCentralDirectory(bytes);
  if (eocd < 0) return { ok: false, reason: "CORRUPT" };

  const entryCount = bytes.readUInt16LE(eocd + 10);
  const directorySize = bytes.readUInt32LE(eocd + 12);
  const directoryOffset = bytes.readUInt32LE(eocd + 16);

  if (entryCount === 0xffff || directorySize === 0xffffffff || directoryOffset === 0xffffffff) {
    return { ok: false, reason: "ZIP64" };
  }
  if (entryCount > limits.maxEntries) return { ok: false, reason: "TOO_MANY_ENTRIES" };
  if (directoryOffset + directorySize > bytes.length) return { ok: false, reason: "CORRUPT" };

  const entries: ZipEntryInfo[] = [];
  let total = 0;
  let cursor = directoryOffset;

  for (let i = 0; i < entryCount; i++) {
    if (cursor + 46 > bytes.length || bytes.readUInt32LE(cursor) !== CENTRAL_SIGNATURE) {
      return { ok: false, reason: "CORRUPT" };
    }
    const compressedSize = bytes.readUInt32LE(cursor + 20);
    const uncompressedSize = bytes.readUInt32LE(cursor + 24);
    const nameLength = bytes.readUInt16LE(cursor + 28);
    const extraLength = bytes.readUInt16LE(cursor + 30);
    const commentLength = bytes.readUInt16LE(cursor + 32);
    const nameEnd = cursor + 46 + nameLength;
    if (nameEnd > bytes.length) return { ok: false, reason: "CORRUPT" };

    if (compressedSize === 0xffffffff || uncompressedSize === 0xffffffff) {
      return { ok: false, reason: "ZIP64" };
    }
    if (uncompressedSize > limits.maxEntryUncompressedBytes) {
      return { ok: false, reason: "TOO_LARGE" };
    }
    total += uncompressedSize;
    if (total > limits.maxTotalUncompressedBytes) return { ok: false, reason: "TOO_LARGE" };

    entries.push({
      name: bytes.toString("utf8", cursor + 46, nameEnd),
      compressedSize,
      uncompressedSize,
    });
    cursor = nameEnd + extraLength + commentLength;
  }

  return { ok: true, entries, totalUncompressedBytes: total };
}

/** True when the archive has the parts every WordprocessingML package requires. */
export function looksLikeDocx(entries: readonly ZipEntryInfo[]): boolean {
  const names = new Set(entries.map((entry) => entry.name));
  return names.has("[Content_Types].xml") && names.has("word/document.xml");
}
