/**
 *   POST   /images        multipart, field "file": one listing picture → { id, thumb, medium, large, width, height }
 *   DELETE /images/:id    an own picture (free, or on an own listing)
 * A fresh picture belongs to nobody's listing until POST/PATCH /listings names it; unused ones go after 24 h.
 */
const express = require('express');
const multer = require('multer');
const { z } = require('zod');
const { env } = require('../../config/env');
const { getPool } = require('../../config/db');
const { validate } = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { uploadLimiter } = require('../../middleware/rateLimit');
const { badRequest, notFound, tooMany, AppError } = require('../../core/errors');
const { saveListingImage, removeImageFiles, imageUrls, MAX_BYTES } = require('./process');
const repo = require('./repo');

const router = express.Router();
const DAILY_LIMIT = 200;

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_BYTES, files: 1, fields: 0 } });

const oneFile = (req, res, next) => upload.single('file')(req, res, (error) => {
  if (!error) return next();
  if (error.code === 'LIMIT_FILE_SIZE') return next(new AppError(413, 'FILE_TOO_LARGE', 'Зураг 10 MB-аас их байна'));
  return next(badRequest('Нэг зураг «file» нэрээр илгээнэ үү', 'UPLOAD_INVALID'));
});

router.post('/images', requireAuth, uploadLimiter, oneFile, async (req, res) => {
  if (!req.file) throw badRequest('Зураг сонгоогүй байна', 'UPLOAD_INVALID', { fields: { file: 'Зураг сонгоно уу' } });
  const pool = getPool();
  if (await repo.countToday(pool, req.user.id) >= DAILY_LIMIT) throw tooMany('Өнөөдөр хэт олон зураг орууллаа', 'UPLOAD_DAILY_LIMIT');
  let saved;
  try {
    saved = await saveListingImage(req.file.buffer, env().filesDir);
  } catch (error) {
    if (error.reason) throw badRequest(error.reason, 'IMAGE_INVALID', { fields: { file: error.reason } });
    throw error;
  }
  try {
    const row = await repo.insert(pool, { userId: req.user.id, file: saved.name, width: saved.width, height: saved.height });
    res.status(201).json({ data: { id: String(row.id), ...imageUrls(row.file, row.width, row.height) } });
  } catch (error) {
    await removeImageFiles(env().filesDir, saved.name);
    throw error;
  }
});

const idParam = z.object({ id: z.string().regex(/^\d{1,18}$/, 'Буруу дугаар') });

router.delete('/images/:id', requireAuth, uploadLimiter, validate({ params: idParam }), async (req, res) => {
  const row = await repo.removeOwn(getPool(), req.user.id, req.params.id);
  if (!row) throw notFound('Зураг олдсонгүй', 'IMAGE_NOT_FOUND');
  await removeImageFiles(env().filesDir, row.file);
  res.json({ data: { deleted: true } });
});

module.exports = router;
