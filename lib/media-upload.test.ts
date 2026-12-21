import assert from 'node:assert/strict';
import test from 'node:test';
import {
  captionFromFilename,
  mediaLimitFor,
  MEDIA_LIMITS,
  sniffMedia,
  stripMediaMetadata,
} from './media-upload';

function pngChunk(type: string, data: Buffer): Buffer {
  const header = Buffer.alloc(8);
  header.writeUInt32BE(data.length, 0);
  header.write(type, 4, 'ascii');
  const crc = Buffer.alloc(4);
  return Buffer.concat([header, data, crc]);
}

function webpChunk(fourcc: string, data: Buffer): Buffer {
  const header = Buffer.alloc(8);
  header.write(fourcc, 0, 'ascii');
  header.writeUInt32LE(data.length, 4);
  const pad = data.length % 2 === 1 ? Buffer.alloc(1) : Buffer.alloc(0);
  return Buffer.concat([header, data, pad]);
}

function isoBox(type: string, payload: Buffer): Buffer {
  const header = Buffer.alloc(8);
  header.writeUInt32BE(payload.length + 8, 0);
  header.write(type, 4, 'latin1');
  return Buffer.concat([header, payload]);
}

function ebmlElement(id: number[], payload: Buffer): Buffer {
  const idBuf = Buffer.from(id);
  const size = payload.length;
  let length = 1;
  while (size > 2 ** (7 * length) - 2) length += 1;
  const sizeBuf = Buffer.alloc(length);
  let value = size;
  for (let i = length - 1; i >= 0; i -= 1) {
    sizeBuf[i] = value & 0xff;
    value >>= 8;
  }
  sizeBuf[0] |= 1 << (8 - length);
  return Buffer.concat([idBuf, sizeBuf, payload]);
}

function readEbmlVoid(buf: Buffer, offset: number): number {
  assert.equal(buf[offset], 0xec);
  const first = buf[offset + 1];
  let length = 1;
  let mask = 0x80;
  while ((first & mask) === 0) {
    length += 1;
    mask >>= 1;
  }
  let size = first & (mask - 1);
  for (let i = 1; i < length; i += 1) {
    size = size * 256 + buf[offset + 1 + i];
  }
  return 1 + length + size;
}

test('sniffs supported image and video magic bytes', () => {
  assert.deepEqual(
    sniffMedia(Buffer.from([0xff, 0xd8, 0xff, 0xe0])),
    { kind: 'photo', mimeType: 'image/jpeg', extension: 'jpg' }
  );
  assert.deepEqual(
    sniffMedia(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])),
    { kind: 'photo', mimeType: 'image/png', extension: 'png' }
  );
  assert.deepEqual(
    sniffMedia(Buffer.from('RIFF\u0000\u0000\u0000\u0000WEBP', 'ascii')),
    { kind: 'photo', mimeType: 'image/webp', extension: 'webp' }
  );
  assert.deepEqual(
    sniffMedia(Buffer.from('\u0000\u0000\u0000\u0018ftypisom', 'ascii')),
    { kind: 'video', mimeType: 'video/mp4', extension: 'mp4' }
  );
  assert.deepEqual(
    sniffMedia(Buffer.from('\u0000\u0000\u0000\u0014ftypqt  ', 'ascii')),
    { kind: 'video', mimeType: 'video/quicktime', extension: 'mov' }
  );
  assert.deepEqual(
    sniffMedia(Buffer.from([0x1a, 0x45, 0xdf, 0xa3])),
    { kind: 'video', mimeType: 'video/webm', extension: 'webm' }
  );
  assert.equal(sniffMedia(Buffer.from('<html>not media</html>')), null);
});

test('rejects non-video ftyp brands such as HEIC and M4A', () => {
  assert.equal(
    sniffMedia(Buffer.from('\u0000\u0000\u0000\u0018ftypheic', 'ascii')),
    null
  );
  assert.equal(
    sniffMedia(Buffer.from('\u0000\u0000\u0000\u0018ftypM4A ', 'ascii')),
    null
  );
});

test('unknown MIME is rejected even with a plausible extension', () => {
  const fake = Buffer.from('GIF89a not supported');
  assert.equal(sniffMedia(fake), null);
});

test('strips EXIF/IPTC segments from JPEG while keeping image data', () => {
  const jpeg = Buffer.from([
    0xff, 0xd8,
    0xff, 0xe1, 0x00, 0x08, 0x45, 0x78, 0x69, 0x66, 0x00, 0x00,
    0xff, 0xed, 0x00, 0x06, 0x49, 0x50, 0x54, 0x43,
    0xff, 0xdb, 0x00, 0x04, 0x00, 0x01,
    0xff, 0xda, 0x00, 0x02, 0x11, 0x22, 0xff, 0xd9,
  ]);
  const detected = sniffMedia(jpeg);
  assert.ok(detected);
  const clean = stripMediaMetadata(jpeg, detected);
  assert.equal(clean.subarray(0, 2).toString('hex'), 'ffd8');
  assert.equal(clean.includes(Buffer.from('Exif', 'ascii')), false);
  assert.equal(clean.includes(Buffer.from('IPTC', 'ascii')), false);
  assert.equal(clean.includes(Buffer.from([0xff, 0xdb])), true);
  assert.equal(clean.includes(Buffer.from([0xff, 0xda])), true);
});

test('strips text/EXIF chunks from PNG and keeps image chunks', () => {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const png = Buffer.concat([
    signature,
    pngChunk('IHDR', Buffer.alloc(13)),
    pngChunk('tEXt', Buffer.from('Comment\u0000secret', 'binary')),
    pngChunk('eXIf', Buffer.from('Exif\u0000\u0000', 'binary')),
    pngChunk('IDAT', Buffer.from([1, 2, 3])),
    pngChunk('IEND', Buffer.alloc(0)),
  ]);
  const detected = sniffMedia(png);
  assert.ok(detected);
  const clean = stripMediaMetadata(png, detected);
  assert.equal(clean.includes(Buffer.from('tEXt', 'ascii')), false);
  assert.equal(clean.includes(Buffer.from('eXIf', 'ascii')), false);
  assert.equal(clean.includes(Buffer.from('IHDR', 'ascii')), true);
  assert.equal(clean.includes(Buffer.from('IDAT', 'ascii')), true);
  assert.equal(clean.includes(Buffer.from('IEND', 'ascii')), true);
});

test('strips EXIF/XMP chunks from WebP and rewrites RIFF size', () => {
  const flags = Buffer.alloc(4);
  flags[0] = 0x0c;
  const chunks = Buffer.concat([
    webpChunk('VP8X', flags),
    webpChunk('EXIF', Buffer.from('Exif data', 'ascii')),
    webpChunk('XMP ', Buffer.from('<xmp/>', 'ascii')),
    webpChunk('VP8 ', Buffer.from([1, 2, 3, 4, 5])),
  ]);
  const header = Buffer.alloc(12);
  header.write('RIFF', 0, 'ascii');
  header.writeUInt32LE(4 + chunks.length, 4);
  header.write('WEBP', 8, 'ascii');
  const webp = Buffer.concat([header, chunks]);

  const detected = sniffMedia(webp);
  assert.ok(detected);
  const clean = stripMediaMetadata(webp, detected);
  assert.equal(clean.includes(Buffer.from('EXIF', 'ascii')), false);
  assert.equal(clean.includes(Buffer.from('XMP ', 'ascii')), false);
  assert.equal(clean.includes(Buffer.from('VP8 ', 'ascii')), true);
  // VP8X payload starts at byte 20 after RIFF header and chunk header.
  assert.equal(clean[20] & 0x0c, 0);
  assert.equal(clean.readUInt32LE(4), clean.length - 8);
});

test('strips MP4/MOV metadata boxes and timestamps without moving data', () => {
  const times = Buffer.alloc(16);
  times[0] = 0; // version 0
  times.writeUInt32BE(0x11223344, 4);
  times.writeUInt32BE(0x55667788, 8);
  const mvhd = isoBox('mvhd', times);
  const tkhd = isoBox('tkhd', times);
  const mdhd = isoBox('mdhd', times);

  const stcoPayload = Buffer.alloc(8);
  stcoPayload.writeUInt32BE(1, 4);
  stcoPayload.writeUInt32BE(0x41424344, 4);
  const stco = isoBox('stco', stcoPayload);
  const minf = isoBox('minf', isoBox('stbl', stco));
  const mdia = isoBox('mdia', Buffer.concat([mdhd, minf]));
  const trak = isoBox('trak', Buffer.concat([tkhd, mdia]));

  const udta = isoBox(
    'udta',
    Buffer.concat([
      isoBox('\u00a9xyz', Buffer.from('+37.7749-122.4194/', 'ascii')),
      isoBox('\u00a9nam', Buffer.from('SecretCamera', 'ascii')),
    ])
  );
  const meta = isoBox(
    'meta',
    Buffer.concat([Buffer.alloc(4), isoBox('XMP_', Buffer.from('xmp-private'))])
  );
  const uuid = isoBox('uuid', Buffer.from('xmp-uuid-private'));
  const moov = isoBox('moov', Buffer.concat([mvhd, trak, udta, meta, uuid]));
  const ftyp = isoBox('ftyp', Buffer.from('isommp42', 'ascii'));
  const mdat = isoBox('mdat', Buffer.from([1, 2, 3, 4, 5, 6]));
  const original = Buffer.concat([ftyp, moov, mdat]);

  const detected = sniffMedia(original);
  assert.ok(detected);
  const clean = stripMediaMetadata(original, detected);

  assert.equal(clean.length, original.length);
  assert.equal(clean.includes(Buffer.from('SecretCamera', 'ascii')), false);
  assert.equal(clean.includes(Buffer.from('xmp-private', 'ascii')), false);
  assert.equal(clean.includes(Buffer.from('xmp-uuid-private', 'ascii')), false);
  assert.equal(clean.includes(Buffer.from('+37.7749', 'ascii')), false);
  assert.deepEqual(clean.subarray(-mdat.length), mdat);

  // mvhd, tkhd and mdhd creation/modification times are zeroed.
  for (const term of ['mvhd', 'tkhd', 'mdhd']) {
    const start = clean.indexOf(Buffer.from(term, 'latin1'));
    assert.ok(start > 0);
    assert.equal(clean.readUInt32BE(start + 4 + 4), 0);
    assert.equal(clean.readUInt32BE(start + 4 + 8), 0);
  }

  // Container payloads vanished, but headers still parse as boxes.
  assert.equal(clean.includes(Buffer.from('udta', 'latin1')), false);
  assert.equal(clean.includes(Buffer.from('meta', 'latin1')), false);
  assert.equal(clean.includes(Buffer.from('uuid', 'latin1')), false);
});

test('strips WebM metadata while preserving element sizes', () => {
  const ebml = ebmlElement([0x1a, 0x45, 0xdf, 0xa3], Buffer.from([1, 2]));
  const info = ebmlElement(
    [0x15, 0x49, 0xa9, 0x66],
    Buffer.concat([
      ebmlElement([0x44, 0x89], Buffer.from([0x40, 0x00])), // Duration
      ebmlElement([0x44, 0x61], Buffer.from([1, 2, 3, 4, 5, 6, 7, 8])),
      ebmlElement([0x7b, 0xa9], Buffer.from('PrivateTitle', 'ascii')),
      ebmlElement([0x4d, 0x80], Buffer.from('CameraApp', 'ascii')),
      ebmlElement([0x57, 0x41], Buffer.from('EditingApp', 'ascii')),
    ])
  );
  const trackEntry = ebmlElement(
    [0xae],
    Buffer.concat([
      ebmlElement([0x53, 0x6e], Buffer.from('IMG_1234.MOV', 'ascii')),
      ebmlElement([0xd7], Buffer.from([1])), // TrackNumber
    ])
  );
  const tracks = ebmlElement(
    [0x16, 0x54, 0xae, 0x6b],
    trackEntry
  );
  const tags = ebmlElement(
    [0x12, 0x54, 0xc3, 0x67],
    Buffer.from('location=private', 'ascii')
  );
  const cluster = ebmlElement(
    [0x1f, 0x43, 0xb6, 0x75],
    Buffer.from([1, 2, 3, 4])
  );
  const segment = ebmlElement(
    [0x18, 0x53, 0x80, 0x67],
    Buffer.concat([info, tracks, tags, cluster])
  );
  const original = Buffer.concat([ebml, segment]);

  const detected = sniffMedia(original);
  assert.ok(detected);
  const clean = stripMediaMetadata(original, detected);

  assert.equal(clean.length, original.length);
  assert.equal(clean.includes(Buffer.from('PrivateTitle', 'ascii')), false);
  assert.equal(clean.includes(Buffer.from('CameraApp', 'ascii')), false);
  assert.equal(clean.includes(Buffer.from('EditingApp', 'ascii')), false);
  assert.equal(clean.includes(Buffer.from('IMG_1234.MOV', 'ascii')), false);
  assert.equal(clean.includes(Buffer.from('location=private', 'ascii')), false);
  assert.equal(clean.includes(Buffer.from([0x40, 0x00])), true);
  assert.equal(clean.includes(Buffer.from([1, 2, 3, 4])), true);

  // Tags is now a Void element spanning the original element length.
  const tagsStart = original.indexOf(Buffer.from([0x12, 0x54, 0xc3, 0x67]));
  assert.ok(tagsStart > 0);
  assert.equal(readEbmlVoid(clean, tagsStart), tags.length);
});

test('rejects malformed video containers', () => {
  const truncatedMp4 = Buffer.concat([
    Buffer.from('\u0000\u0000\u0000\u0018ftypisom', 'ascii'),
    Buffer.from([0x00, 0x00, 0x00, 0x20, 0x6d, 0x6f, 0x6f, 0x76]),
  ]);
  const detectedMp4 = sniffMedia(truncatedMp4);
  assert.ok(detectedMp4);
  assert.throws(() => stripMediaMetadata(truncatedMp4, detectedMp4));

  const truncatedWebm = Buffer.from([
    0x1a, 0x45, 0xdf, 0xa3, 0x80,
  ]);
  const detectedWebm = sniffMedia(truncatedWebm);
  assert.ok(detectedWebm);
  assert.throws(() => stripMediaMetadata(truncatedWebm, detectedWebm));
});

test('captions and size limits are stable', () => {
  assert.equal(captionFromFilename('flower-day-63.JPG'), 'flower-day-63');
  assert.equal(captionFromFilename('.jpg'), null);
  assert.equal(mediaLimitFor('photo'), MEDIA_LIMITS.maxImageBytes);
  assert.equal(mediaLimitFor('video'), MEDIA_LIMITS.maxVideoBytes);
});
