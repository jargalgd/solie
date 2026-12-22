/**
 * Chat (PLAN §6.5, §8.2):
 *   POST /listings/:id/conversation          the buyer opens (or reopens) the chat about a listing
 *   GET  /conversations?cursor=               mine, latest first
 *   GET  /conversations/unread                { unread }: messages not read yet, all chats
 *   GET  /conversations/:id
 *   GET  /conversations/:id/messages?before=<id> | ?after=<id>
 *   POST /conversations/:id/messages          { clientId (uuid), body }
 *   POST /conversations/:id/images            multipart: file, clientId
 *   POST /conversations/:id/read              { upTo: <message id> }
 *   GET  /messages/:id/image?size=t|l         a chat picture, for the two people only
 *   POST /ws-ticket                           { ticket, expiresIn }: a one-use key for /api/v1/ws (30 s)
 */
const express = require('express');
const multer = require('multer');
const { z } = require('zod');
const { validate } = require('../../middleware/validate');
const { requireAuth } = require('../../middleware/auth');
const { chatLimiter, uploadLimiter } = require('../../middleware/rateLimit');
const { badRequest, AppError } = require('../../core/errors');
const { MAX_BYTES } = require('../images/process');
const { issueTicket } = require('./realtime');
const service = require('./service');

const router = express.Router();

const ID = /^\d{1,18}$/;
const idParam = z.object({ id: z.string().regex(ID, 'Буруу дугаар') });
const clientId = z.uuid('clientId нь UUID');

/** The list cursor: last_message_at + id, opaque to clients. */
const encode = (next) => (next ? Buffer.from(JSON.stringify([next.at, next.id])).toString('base64url') : null);
const decode = (cursor) => {
  if (!cursor) return null;
  try {
    const [at, id] = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
    if (Number.isNaN(Date.parse(at)) || !ID.test(String(id))) throw new Error('bad');
    return { at, id };
  } catch {
    throw badRequest('Хуудасны заагч буруу', 'CURSOR_INVALID');
  }
};

router.post('/listings/:id/conversation', requireAuth, chatLimiter, validate({ params: idParam }), async (req, res) => {
  res.json({ data: await service.start(req.user.id, req.params.id) });
});

router.get('/conversations', requireAuth, validate({ query: z.object({ cursor: z.string().max(200).optional() }) }), async (req, res) => {
  const page = await service.list(req.user.id, decode(req.validQuery.cursor));
  res.json({ data: page.data, next: encode(page.next) });
});

router.get('/conversations/unread', requireAuth, async (req, res) => {
  res.json({ data: await service.unread(req.user.id) });
});

router.get('/conversations/:id', requireAuth, validate({ params: idParam }), async (req, res) => {
  res.json({ data: await service.get(req.user.id, req.params.id) });
});

const messagesQuery = z.object({
  before: z.string().regex(ID).optional(),
  after: z.string().regex(/^\d{1,18}$/).optional(),
}).refine((v) => !(v.before && v.after), { message: 'before эсвэл after, аль нэг нь', path: ['after'] });

router.get('/conversations/:id/messages', requireAuth, validate({ params: idParam, query: messagesQuery }), async (req, res) => {
  res.json(await service.messages(req.user.id, req.params.id, req.validQuery));
});

const messageBody = z.object({
  clientId,
  body: z.string().trim().min(1, 'Хоосон мессеж').max(2000, '2000 хүртэл тэмдэгт'),
});

router.post('/conversations/:id/messages', requireAuth, chatLimiter, validate({ params: idParam, body: messageBody }), async (req, res) => {
  const { message, created } = await service.send(req.user.id, req.params.id, req.body);
  res.status(created ? 201 : 200).json({ data: message });
});

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_BYTES, files: 1, fields: 2 } });
const oneFile = (req, res, next) => upload.single('file')(req, res, (error) => {
  if (!error) return next();
  if (error.code === 'LIMIT_FILE_SIZE') return next(new AppError(413, 'FILE_TOO_LARGE', 'Зураг 10 MB-аас их байна'));
  return next(badRequest('Нэг зураг «file» нэрээр илгээнэ үү', 'UPLOAD_INVALID'));
});

router.post('/conversations/:id/images', requireAuth, uploadLimiter, oneFile, validate({ params: idParam }), async (req, res) => {
  if (!req.file) throw badRequest('Зураг сонгоогүй байна', 'UPLOAD_INVALID', { fields: { file: 'Зураг сонгоно уу' } });
  const parsed = clientId.safeParse(req.body?.clientId);
  if (!parsed.success) throw badRequest('clientId нь UUID', 'VALIDATION_FAILED', { fields: { clientId: 'clientId нь UUID' } });
  const { message, created } = await service.sendImage(req.user.id, req.params.id, { clientId: parsed.data, buffer: req.file.buffer });
  res.status(created ? 201 : 200).json({ data: message });
});

router.post('/conversations/:id/read', requireAuth, validate({ params: idParam, body: z.object({ upTo: z.string().regex(ID) }) }), async (req, res) => {
  res.json({ data: await service.markRead(req.user.id, req.params.id, req.body.upTo) });
});

router.get('/messages/:id/image', requireAuth, validate({ params: idParam, query: z.object({ size: z.enum(['t', 'l']).default('l') }) }), async (req, res) => {
  const file = await service.imageFile(req.user.id, req.params.id, req.validQuery.size);
  res.set('Cache-Control', 'private, max-age=86400');
  res.type('image/webp').sendFile(file);
});

router.post('/ws-ticket', requireAuth, chatLimiter, (req, res) => {
  res.json({ data: issueTicket(req.user.id) });
});

module.exports = router;
