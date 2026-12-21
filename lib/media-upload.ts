/**
 * Media upload validation and metadata stripping.
 *
 * Kept free of `server-only` so unit tests can import it directly. File type is
 * detected from magic bytes rather than trusting the browser's MIME type.
 * Images have EXIF/XMP/IPTC metadata stripped before they touch disk.
 */

import { MEDIA_LIMITS } from './media-upload-limits';

export type UploadKind = 'photo' | 'video';

export interface DetectedMedia {
  kind: UploadKind;
  mimeType: string;
  extension: string;
}

export { MEDIA_LIMITS };

const PNG_SIGNATURE = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a,
]);

const MP4_VIDEO_BRANDS = new Set([
  'isom',
  'iso2',
  'iso3',
  'iso4',
  'iso5',
  'iso6',
  'mp41',
  'mp42',
  'avc1',
  'M4V ',
  'M4VH',
  'M4VP',
  'dash',
  'msnv',
  'f4v ',
]);

export function sniffMedia(buffer: Buffer): DetectedMedia | null {
  if (
    buffer.length >= 3 &&
    buffer[0] === 0xff &&
    buffer[1] === 0xd8 &&
    buffer[2] === 0xff
  ) {
    return { kind: 'photo', mimeType: 'image/jpeg', extension: 'jpg' };
  }

  if (
    buffer.length >= PNG_SIGNATURE.length &&
    buffer.subarray(0, PNG_SIGNATURE.length).equals(PNG_SIGNATURE)
  ) {
    return { kind: 'photo', mimeType: 'image/png', extension: 'png' };
  }

  if (
    buffer.length >= 12 &&
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP'
  ) {
    return { kind: 'photo', mimeType: 'image/webp', extension: 'webp' };
  }

  if (
    buffer.length >= 12 &&
    buffer.subarray(4, 8).toString('ascii') === 'ftyp'
  ) {
    const brand = buffer.subarray(8, 12).toString('latin1');
    if (brand === 'qt  ') {
      return { kind: 'video', mimeType: 'video/quicktime', extension: 'mov' };
    }
    // Only accept video MP4 brands; HEIC/AVIF/M4A share the ftyp header.
    if (MP4_VIDEO_BRANDS.has(brand)) {
      return { kind: 'video', mimeType: 'video/mp4', extension: 'mp4' };
    }
    return null;
  }

  if (
    buffer.length >= 4 &&
    buffer[0] === 0x1a &&
    buffer[1] === 0x45 &&
    buffer[2] === 0xdf &&
    buffer[3] === 0xa3
  ) {
    return { kind: 'video', mimeType: 'video/webm', extension: 'webm' };
  }

  return null;
}

/**
 * Drops JPEG APP1 (EXIF/XMP) and APP13 (IPTC/Photoshop) segments, keeping the
 * image data and colour profile intact.
 */
function stripJpegMetadata(input: Buffer): Buffer {
  const parts: Buffer[] = [input.subarray(0, 2)];
  let offset = 2;

  while (offset < input.length) {
    if (input[offset] !== 0xff) {
      parts.push(input.subarray(offset));
      break;
    }

    let markerPos = offset;
    while (markerPos < input.length && input[markerPos] === 0xff) {
      markerPos += 1;
    }
    if (markerPos >= input.length) {
      parts.push(input.subarray(offset));
      break;
    }

    const marker = input[markerPos];

    if (marker === 0xd9) {
      parts.push(input.subarray(offset, markerPos + 1));
      break;
    }

    // Start of scan: everything after this is entropy-coded image data.
    if (marker === 0xda) {
      parts.push(input.subarray(offset));
      break;
    }

    // Standalone markers (RSTn, TEM).
    if (marker === 0x01 || (marker >= 0xd0 && marker <= 0xd7)) {
      parts.push(input.subarray(offset, markerPos + 1));
      offset = markerPos + 1;
      continue;
    }

    if (markerPos + 3 > input.length) {
      parts.push(input.subarray(offset));
      break;
    }

    const segmentLength = input.readUInt16BE(markerPos + 1);
    const segmentEnd = markerPos + 1 + segmentLength;
    if (segmentLength < 2 || segmentEnd > input.length) {
      parts.push(input.subarray(offset));
      break;
    }

    const drop = marker === 0xe1 || marker === 0xed || marker === 0xfe;
    if (!drop) {
      parts.push(input.subarray(offset, segmentEnd));
    }
    offset = segmentEnd;
  }

  return Buffer.concat(parts);
}

/** Drops PNG metadata chunks (EXIF, text/XMP, timestamps). */
function stripPngMetadata(input: Buffer): Buffer {
  const parts: Buffer[] = [input.subarray(0, 8)];
  const dropped = new Set(['eXIf', 'tEXt', 'zTXt', 'iTXt', 'tIME']);
  let offset = 8;

  while (offset + 12 <= input.length) {
    const length = input.readUInt32BE(offset);
    const type = input.subarray(offset + 4, offset + 8).toString('ascii');
    const end = offset + 12 + length;
    if (end > input.length) {
      throw new Error('invalid_png');
    }
    if (!dropped.has(type)) {
      parts.push(input.subarray(offset, end));
    }
    offset = end;
  }

  if (offset !== input.length) {
    throw new Error('invalid_png');
  }

  return Buffer.concat(parts);
}

/** Drops WebP EXIF/XMP chunks and rewrites the RIFF size. */
function stripWebpMetadata(input: Buffer): Buffer {
  const chunks: Buffer[] = [];
  const dropped = new Set(['EXIF', 'XMP ']);
  let offset = 12;

  while (offset + 8 <= input.length) {
    const fourcc = input.subarray(offset, offset + 4).toString('ascii');
    const size = input.readUInt32LE(offset + 4);
    const dataStart = offset + 8;
    const dataEnd = dataStart + size;
    const paddedEnd = dataEnd + (size % 2);
    if (paddedEnd > input.length) {
      throw new Error('invalid_webp');
    }

    if (!dropped.has(fourcc)) {
      const chunk = Buffer.alloc(8 + size + (size % 2));
      input.copy(chunk, 0, offset, dataStart + size);
      if (fourcc === 'VP8X' && size >= 1) {
        // Clear the EXIF (0x08) and XMP (0x04) feature flags so the header
        // matches the chunks that remain.
        chunk[8] &= ~0x0c;
      }
      if (size % 2 === 1) chunk[chunk.length - 1] = 0;
      chunks.push(chunk);
    }

    offset = paddedEnd;
  }

  if (offset !== input.length) {
    throw new Error('invalid_webp');
  }

  const payload = Buffer.concat(chunks);
  const header = Buffer.alloc(12);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(4 + payload.length, 4);
  header.write('WEBP', 8, 'ascii');
  return Buffer.concat([header, payload]);
}

interface IsoBox {
  start: number;
  contentStart: number;
  end: number;
  type: string;
}

const MP4_METADATA_BOXES = new Set(['udta', 'meta', 'uuid', 'XMP_']);
const MP4_CONTAINER_BOXES = new Set([
  'moov',
  'trak',
  'mdia',
  'minf',
  'stbl',
]);
const MP4_TIME_BOXES = new Set(['mvhd', 'tkhd', 'mdhd']);

function tailIsZero(buf: Buffer, start: number, end: number): boolean {
  for (let i = start; i < end; i += 1) {
    if (buf[i] !== 0) return false;
  }
  return true;
}

function readIsoBox(buf: Buffer, offset: number, limit: number): IsoBox {
  if (offset + 8 > limit) throw new Error('invalid_mp4');

  let size = buf.readUInt32BE(offset);
  const type = buf.toString('latin1', offset + 4, offset + 8);
  let headerSize = 8;

  if (size === 1) {
    if (offset + 16 > limit) throw new Error('invalid_mp4');
    const large = buf.readBigUInt64BE(offset + 8);
    if (large > BigInt(limit - offset)) throw new Error('invalid_mp4');
    size = Number(large);
    headerSize = 16;
  } else if (size === 0) {
    size = limit - offset;
  }

  if (size < headerSize || offset + size > limit) {
    throw new Error('invalid_mp4');
  }

  return {
    start: offset,
    contentStart: offset + headerSize,
    end: offset + size,
    type,
  };
}

/**
 * Replaces a metadata box with a `free` box of the same byte length. Keeping
 * the size unchanged means chunk offsets in `stco`/`co64` stay valid.
 */
function freeIsoBox(buf: Buffer, box: IsoBox): void {
  buf.write('free', box.start + 4, 'latin1');
  buf.fill(0, box.contentStart, box.end);
}

function zeroIsoTimes(buf: Buffer, box: IsoBox): void {
  const payload = box.contentStart;
  if (payload + 4 > box.end) throw new Error('invalid_mp4');

  const version = buf[payload];
  if (version === 1) {
    if (payload + 20 > box.end) throw new Error('invalid_mp4');
    buf.fill(0, payload + 4, payload + 20);
  } else if (version === 0) {
    if (payload + 12 > box.end) throw new Error('invalid_mp4');
    buf.fill(0, payload + 4, payload + 12);
  } else {
    throw new Error('invalid_mp4');
  }
}

function sanitizeIsoContainer(buf: Buffer, start: number, end: number): void {
  let offset = start;
  while (offset < end) {
    if (end - offset < 8) {
      if (!tailIsZero(buf, offset, end)) throw new Error('invalid_mp4');
      return;
    }

    const box = readIsoBox(buf, offset, end);
    if (MP4_METADATA_BOXES.has(box.type)) {
      freeIsoBox(buf, box);
    } else if (MP4_TIME_BOXES.has(box.type)) {
      zeroIsoTimes(buf, box);
    } else if (MP4_CONTAINER_BOXES.has(box.type)) {
      sanitizeIsoContainer(buf, box.contentStart, box.end);
    }
    offset = box.end;
  }
}

/** Zeroes container metadata in MP4/MOV in place without moving media data. */
function stripMp4Metadata(input: Buffer): Buffer {
  const out = Buffer.from(input);
  let offset = 0;
  let sawMoov = false;

  while (offset < out.length) {
    if (out.length - offset < 8) {
      if (tailIsZero(out, offset, out.length)) break;
      throw new Error('invalid_mp4');
    }

    const box = readIsoBox(out, offset, out.length);
    if (MP4_METADATA_BOXES.has(box.type)) {
      freeIsoBox(out, box);
    } else if (box.type === 'moov') {
      sawMoov = true;
      sanitizeIsoContainer(out, box.contentStart, box.end);
    }
    offset = box.end;
  }

  if (!sawMoov) throw new Error('invalid_mp4');
  return out;
}

interface EbmlElement {
  id: number;
  start: number;
  dataStart: number;
  end: number;
}

const WEBM_SEGMENT = 0x18538067;
const WEBM_INFO = 0x1549a966;
const WEBM_TRACKS = 0x1654ae6b;
const WEBM_TRACK_ENTRY = 0xae;
const WEBM_TRACK_NAME = 0x536e;
const WEBM_TAGS = 0x1254c367;
const WEBM_ATTACHMENTS = 0x1941a469;

const WEBM_INFO_METADATA = new Set([
  0x4461, // DateUTC
  0x7384, // SegmentFilename
  0x7ba9, // Title
  0x4d80, // MuxingApp
  0x5741, // WritingApp
]);

function parseEbmlId(
  buf: Buffer,
  offset: number,
  limit: number
): { id: number; length: number } {
  if (offset >= limit) throw new Error('invalid_webm');
  const first = buf[offset];
  if (first === 0) throw new Error('invalid_webm');

  let length = 1;
  let mask = 0x80;
  while ((first & mask) === 0) {
    length += 1;
    mask >>= 1;
    if (length > 4) throw new Error('invalid_webm');
  }
  if (offset + length > limit) throw new Error('invalid_webm');

  let id = 0;
  for (let i = 0; i < length; i += 1) {
    id = id * 256 + buf[offset + i];
  }
  return { id, length };
}

function parseEbmlSize(
  buf: Buffer,
  offset: number,
  limit: number
): { length: number; value: bigint | null } {
  if (offset >= limit) throw new Error('invalid_webm');
  const first = buf[offset];
  if (first === 0) throw new Error('invalid_webm');

  let length = 1;
  let mask = 0x80;
  while ((first & mask) === 0) {
    length += 1;
    mask >>= 1;
    if (length > 8) throw new Error('invalid_webm');
  }
  if (offset + length > limit) throw new Error('invalid_webm');

  let value = BigInt(first & (mask - 1));
  for (let i = 1; i < length; i += 1) {
    value = (value << 8n) | BigInt(buf[offset + i]);
  }

  const unknown = value === (1n << BigInt(7 * length)) - 1n;
  return { length, value: unknown ? null : value };
}

function readEbmlElement(
  buf: Buffer,
  offset: number,
  limit: number
): EbmlElement {
  const idPart = parseEbmlId(buf, offset, limit);
  const sizePart = parseEbmlSize(buf, offset + idPart.length, limit);
  const dataStart = offset + idPart.length + sizePart.length;

  let end = limit;
  if (sizePart.value !== null) {
    const size = sizePart.value;
    if (size > BigInt(limit - dataStart)) throw new Error('invalid_webm');
    end = dataStart + Number(size);
  }

  return { id: idPart.id, start: offset, dataStart, end };
}

/**
 * Replaces a WebM element with a Void element of the same byte length, so
 * Segment sizes and SeekHead/Cues offsets do not move.
 */
function replaceWithVoid(buf: Buffer, start: number, end: number): void {
  const total = end - start;
  if (total < 2) throw new Error('invalid_webm');

  for (let length = 1; length <= 8; length += 1) {
    const dataLength = total - 1 - length;
    if (dataLength < 0) continue;
    const max = (1n << BigInt(7 * length)) - 2n;
    if (BigInt(dataLength) > max) continue;

    buf[start] = 0xec; // Void
    let value = BigInt(dataLength);
    for (let i = length - 1; i >= 0; i -= 1) {
      buf[start + 1 + i] = Number(value & 0xffn);
      value >>= 8n;
    }
    buf[start + 1] |= 1 << (8 - length);
    buf.fill(0, start + 1 + length, end);
    return;
  }

  throw new Error('invalid_webm');
}

function voidEbmlChildren(
  buf: Buffer,
  start: number,
  end: number,
  ids: Set<number>
): void {
  let offset = start;
  while (offset < end) {
    const element = readEbmlElement(buf, offset, end);
    if (ids.has(element.id)) {
      replaceWithVoid(buf, element.start, element.end);
    }
    offset = element.end;
  }
}

function sanitizeWebmTracks(buf: Buffer, start: number, end: number): void {
  let offset = start;
  const names = new Set([WEBM_TRACK_NAME]);
  while (offset < end) {
    const element = readEbmlElement(buf, offset, end);
    if (element.id === WEBM_TRACK_ENTRY) {
      voidEbmlChildren(buf, element.dataStart, element.end, names);
    }
    offset = element.end;
  }
}

function stripWebmMetadata(input: Buffer): Buffer {
  const out = Buffer.from(input);
  let offset = 0;
  let sawSegment = false;

  while (offset < out.length) {
    const element = readEbmlElement(out, offset, out.length);
    if (element.id === WEBM_SEGMENT) {
      sawSegment = true;
      let childOffset = element.dataStart;
      while (childOffset < element.end) {
        const child = readEbmlElement(out, childOffset, element.end);
        if (child.id === WEBM_TAGS || child.id === WEBM_ATTACHMENTS) {
          replaceWithVoid(out, child.start, child.end);
        } else if (child.id === WEBM_INFO) {
          voidEbmlChildren(
            out,
            child.dataStart,
            child.end,
            WEBM_INFO_METADATA
          );
        } else if (child.id === WEBM_TRACKS) {
          sanitizeWebmTracks(out, child.dataStart, child.end);
        }
        childOffset = child.end;
      }
    }
    offset = element.end;
  }

  if (!sawSegment) throw new Error('invalid_webm');
  return out;
}

/**
 * Removes embedded metadata from a validated upload. Images and video
 * containers are rewritten in place without changing their byte length, so
 * playback offsets remain valid.
 */
export function stripMediaMetadata(
  buffer: Buffer,
  detected: DetectedMedia
): Buffer {
  if (detected.kind === 'video') {
    if (detected.mimeType === 'video/webm') return stripWebmMetadata(buffer);
    return stripMp4Metadata(buffer);
  }
  if (detected.mimeType === 'image/jpeg') return stripJpegMetadata(buffer);
  if (detected.mimeType === 'image/png') return stripPngMetadata(buffer);
  if (detected.mimeType === 'image/webp') return stripWebpMetadata(buffer);
  return buffer;
}

export function mediaLimitFor(kind: UploadKind): number {
  return kind === 'photo'
    ? MEDIA_LIMITS.maxImageBytes
    : MEDIA_LIMITS.maxVideoBytes;
}

/** Derives the default caption from an upload's filename. */
export function captionFromFilename(name: string): string | null {
  const withoutExt = name.replace(/\.[^./\\]+$/, '').trim();
  if (!withoutExt) return null;
  return withoutExt.slice(0, 120);
}
