/**
 * Listing pictures (PLAN §4.7, §10): JPEG, PNG or WebP up to 10 MB, recognised by their bytes (never the name or
 * the browser's type), decoded and drawn again by sharp, so nothing of the original file survives: no EXIF, no
 * GPS, no hidden payload. Three WebP sizes are kept; the long side of the largest is 1280 px.
 * The magic-byte checks are adapted from Webmix components/upload_safety/signatures.js.
 */
const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const sharp = require('sharp');

const MAX_BYTES = 10 * 1024 * 1024;
const MAX_PIXELS = 50_000_000;            // a 7000×7000 photo; larger is refused before decoding
const SIZES = { t: 320, m: 640, l: 1280 }; // thumb, medium, large: the long side
const QUALITY = { t: 72, m: 78, l: 82 };

const bytesAt = (head, bytes, offset = 0) => head.length >= offset + bytes.length
  && bytes.every((byte, i) => head[offset + i] === byte);
const asciiAt = (head, text, offset = 0) => head.length >= offset + text.length
  && head.toString('latin1', offset, offset + text.length) === text;

/** 'jpeg' | 'png' | 'webp' by content, or null. */
const sniff = (buffer) => {
  if (bytesAt(buffer, [0xff, 0xd8, 0xff])) return 'jpeg';
  if (bytesAt(buffer, [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';
  if (asciiAt(buffer, 'RIFF') && asciiAt(buffer, 'WEBP', 8)) return 'webp';
  return null;
};

/** iPhone photos (HEIC) are recognised only to give a clear message. */
const isHeic = (buffer) => asciiAt(buffer, 'ftyp', 4) && /^(heic|heix|hevc|mif1|msf1)$/.test(buffer.toString('latin1', 8, 12));

/** A new random name; the folder is the month, so no folder grows without end. */
const newName = (kind, date = new Date()) => {
  const month = date.toISOString().slice(0, 7).replace('-', '');
  return `${kind}/${month}/${crypto.randomBytes(12).toString('base64url')}`;
};

/** Listing pictures are public (nginx serves them); chat pictures are private (the API checks who asks). */
const fileOf = (root, name, size, area = 'public') => path.join(root, area, `${name}-${size}.webp`);

const LISTING = { area: 'public', kind: 'listings', sizes: SIZES, minSide: 200 };
const CHAT = { area: 'private', kind: 'chat', sizes: { t: 320, l: 1280 }, minSide: 50 };

/**
 * Checks and re-encodes one upload. Returns { name, width, height } (the largest size) or throws an Error whose
 * `reason` is a short message for the person.
 */
const saveImage = async (buffer, root, { area, kind, sizes, minSide }) => {
  const refuse = (reason) => Object.assign(new Error(reason), { reason });
  if (!buffer?.length) throw refuse('Файл хоосон байна');
  if (buffer.length > MAX_BYTES) throw refuse('Зураг 10 MB-аас их байна');
  if (!sniff(buffer)) {
    throw refuse(isHeic(buffer) ? 'HEIC зургийг JPEG болгоод оруулна уу' : 'Зөвхөн JPEG, PNG, WebP зураг');
  }
  let meta;
  try {
    meta = await sharp(buffer, { limitInputPixels: MAX_PIXELS }).metadata();
  } catch {
    throw refuse('Зургийг уншиж чадсангүй');
  }
  if (!meta.width || !meta.height) throw refuse('Зургийг уншиж чадсангүй');
  if (meta.width < minSide || meta.height < minSide) throw refuse(`Зураг хэт жижиг байна (${minSide} px-ээс их)`);

  const name = newName(kind);
  await fs.mkdir(path.dirname(fileOf(root, name, 'l', area)), { recursive: true });
  const written = [];
  try {
    let large;
    for (const [size, side] of Object.entries(sizes)) {
      const target = fileOf(root, name, size, area);
      // rotate() applies the EXIF orientation; no withMetadata(), so EXIF / GPS / ICC are dropped
      const info = await sharp(buffer, { limitInputPixels: MAX_PIXELS, failOn: 'error' })
        .rotate()
        .resize({ width: side, height: side, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: QUALITY[size] })
        .toFile(target);
      written.push(target);
      if (size === 'l') large = info;
    }
    return { name, width: large.width, height: large.height };
  } catch (error) {
    await Promise.all(written.map((file) => fs.rm(file, { force: true })));
    if (error.reason) throw error;
    throw refuse('Зургийг уншиж чадсангүй');
  }
};

const saveListingImage = (buffer, root) => saveImage(buffer, root, LISTING);
const saveChatImage = (buffer, root) => saveImage(buffer, root, CHAT);

/** Removes all sizes of one picture; a missing file is fine (the job may run twice). */
const removeImageFiles = async (root, name, { area, sizes } = LISTING) => {
  await Promise.all(Object.keys(sizes).map((size) => fs.rm(fileOf(root, name, size, area), { force: true })));
};
const removeChatImageFiles = (root, name) => removeImageFiles(root, name, CHAT);

/** Where a private chat picture lies on disk (the API sends it after checking the person). */
const chatImagePath = (root, name, size) => fileOf(root, name, size === 't' ? 't' : 'l', 'private');

/** The public addresses of one picture (served from /files by nginx, or by the API in development). */
const imageUrls = (name, width, height) => ({
  thumb: `/files/${name}-t.webp`,
  medium: `/files/${name}-m.webp`,
  large: `/files/${name}-l.webp`,
  width,
  height,
});

module.exports = {
  saveListingImage, saveChatImage, removeImageFiles, removeChatImageFiles, chatImagePath, imageUrls, sniff, MAX_BYTES, SIZES,
};
