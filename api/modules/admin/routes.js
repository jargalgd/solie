/**
 * /admin/* (PLAN §8.2, F-61). Moderator or admin with a fresh second step (middleware/staff.js); roles are the
 * admin's alone. Every write is in audit_logs.
 *   GET  /admin/stats   GET /admin/metrics?days=30   (the pilot numbers, PLAN §13 «Хэмжих»)
 *   GET  /admin/reports?status=open|resolved|rejected&type=&cursor=      GET /admin/reports/:id
 *   POST /admin/reports/:id   { decision: resolve | reject, action?: none | remove_listing | block_user | remove_review, note? }
 *   GET  /admin/listings?q=&status=&userId=&cursor=   POST /admin/listings/:id/remove { reason }   POST /admin/listings/:id/restore
 *   GET  /admin/users?q=&status=&role=&cursor=   GET /admin/users/:id
 *   POST /admin/users/:id/block { reason }   POST /admin/users/:id/unblock   PUT /admin/users/:id/role { role }  (admin)
 *   DELETE /admin/reviews/:id
 *   GET  /admin/categories   PATCH /admin/categories/:id { name?, isActive?, sortOrder?, icon? }
 *   PATCH /admin/regions/:id { name?, isActive?, sortOrder? }
 *   GET  /admin/synonyms   PUT /admin/synonyms { word, canonical }   DELETE /admin/synonyms/:word
 *   GET  /admin/banned-words   PUT /admin/banned-words { word, action }   DELETE /admin/banned-words/:word
 *   GET  /admin/audit?actorId=&targetType=&targetId=&cursor=
 *   GET  /admin/jobs/failed   POST /admin/jobs/:id/retry                                          (admin)
 */
const express = require('express');
const { z } = require('zod');
const { validate } = require('../../middleware/validate');
const { requireStaff } = require('../../middleware/staff');
const service = require('./service');
const ref = require('./reference');

const router = express.Router();
const ID = /^\d{1,18}$/;
const idParam = z.object({ id: z.string().regex(ID, 'Буруу дугаар') });
const cursor = z.string().regex(ID).optional();
const staff = requireStaff('moderator');
const admin = requireStaff('admin');
const note = z.string().trim().max(500, '500 хүртэл тэмдэгт');
const word = z.string().trim().min(1, 'Үгээ бичнэ үү').max(60, '60 хүртэл тэмдэгт');

router.get('/admin/stats', staff, async (_req, res) => { res.json({ data: await ref.stats() }); });

router.get('/admin/metrics', staff, validate({ query: z.object({ days: z.coerce.number().int().min(1).max(365).default(30) }) }), async (req, res) => {
  res.json({ data: await ref.metrics(req.validQuery.days) });
});

router.get('/admin/reports', staff, validate({
  query: z.object({ status: z.enum(['open', 'resolved', 'rejected']).default('open'), type: z.enum(['listing', 'user', 'conversation', 'review']).optional(), cursor }),
}), async (req, res) => { res.json(await service.reports(req.validQuery)); });

router.get('/admin/reports/:id', staff, validate({ params: idParam }), async (req, res) => {
  res.json({ data: await service.report(req.user.id, req.params.id) });
});

router.post('/admin/reports/:id', staff, validate({
  params: idParam,
  body: z.object({
    decision: z.enum(['resolve', 'reject']),
    action: z.enum(['none', 'remove_listing', 'block_user', 'remove_review']).default('none'),
    note: note.optional(),
  }),
}), async (req, res) => { res.json({ data: await service.handle(req.user, req.params.id, req.body) }); });

router.get('/admin/listings', staff, validate({
  query: z.object({
    q: z.string().max(100).optional(),
    status: z.enum(['draft', 'active', 'reserved', 'swapped', 'sold', 'given', 'closed', 'hidden', 'removed']).optional(),
    userId: z.string().regex(ID).optional(),
    cursor,
  }),
}), async (req, res) => { res.json(await service.listings(req.validQuery)); });

router.post('/admin/listings/:id/remove', staff, validate({ params: idParam, body: z.object({ reason: note.min(3, 'Шалтгаанаа бичнэ үү') }) }), async (req, res) => {
  res.json({ data: await service.removeListing(req.user, req.params.id, req.body.reason) });
});

router.post('/admin/listings/:id/restore', staff, validate({ params: idParam }), async (req, res) => {
  res.json({ data: await service.restoreListing(req.user, req.params.id) });
});

router.get('/admin/users', staff, validate({
  query: z.object({
    q: z.string().max(100).optional(),
    status: z.enum(['active', 'blocked']).optional(),
    role: z.enum(['user', 'moderator', 'admin']).optional(),
    cursor,
  }),
}), async (req, res) => { res.json(await service.users(req.validQuery)); });

router.get('/admin/users/:id', staff, validate({ params: idParam }), async (req, res) => {
  res.json({ data: await service.user(req.params.id) });
});

router.post('/admin/users/:id/block', staff, validate({ params: idParam, body: z.object({ reason: note.min(3, 'Шалтгаанаа бичнэ үү') }) }), async (req, res) => {
  res.json({ data: await service.blockUser(req.user, req.params.id, req.body.reason) });
});

router.post('/admin/users/:id/unblock', staff, validate({ params: idParam }), async (req, res) => {
  res.json({ data: await service.unblockUser(req.user, req.params.id) });
});

router.put('/admin/users/:id/role', admin, validate({ params: idParam, body: z.object({ role: z.enum(['user', 'moderator', 'admin']) }) }), async (req, res) => {
  res.json({ data: await service.setRole(req.user, req.params.id, req.body.role) });
});

router.delete('/admin/reviews/:id', staff, validate({ params: idParam }), async (req, res) => {
  res.json({ data: await service.removeReview(req.user, req.params.id) });
});

router.get('/admin/categories', staff, async (_req, res) => { res.json({ data: await ref.categories() }); });

router.patch('/admin/categories/:id', admin, validate({
  params: idParam,
  body: z.object({
    name: z.string().trim().min(2).max(60).optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(10000).optional(),
    icon: z.string().trim().max(40).optional(),
  }).refine((v) => Object.keys(v).length > 0, { message: 'Өөрчлөх зүйлээ бичнэ үү' }),
}), async (req, res) => { res.json({ data: await ref.updateCategory(req.user, req.params.id, req.body) }); });

router.patch('/admin/regions/:id', admin, validate({
  params: idParam,
  body: z.object({
    name: z.string().trim().min(2).max(80).optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.number().int().min(0).max(10000).optional(),
  }).refine((v) => Object.keys(v).length > 0, { message: 'Өөрчлөх зүйлээ бичнэ үү' }),
}), async (req, res) => { res.json({ data: await ref.updateRegion(req.user, req.params.id, req.body) }); });

router.get('/admin/synonyms', staff, async (_req, res) => { res.json({ data: await ref.synonyms() }); });
router.put('/admin/synonyms', staff, validate({ body: z.object({ word, canonical: word }) }), async (req, res) => {
  res.json({ data: await ref.putSynonym(req.user, req.body.word, req.body.canonical) });
});
router.delete('/admin/synonyms/:word', staff, validate({ params: z.object({ word }) }), async (req, res) => {
  res.json({ data: await ref.deleteSynonym(req.user, req.params.word) });
});

router.get('/admin/banned-words', staff, async (_req, res) => { res.json({ data: await ref.bannedWords() }); });
router.put('/admin/banned-words', staff, validate({ body: z.object({ word, action: z.enum(['reject', 'review']) }) }), async (req, res) => {
  res.json({ data: await ref.putBanned(req.user, req.body.word, req.body.action) });
});
router.delete('/admin/banned-words/:word', staff, validate({ params: z.object({ word }) }), async (req, res) => {
  res.json({ data: await ref.deleteBanned(req.user, req.params.word) });
});

router.get('/admin/audit', staff, validate({
  query: z.object({
    actorId: z.string().regex(ID).optional(), targetType: z.string().max(30).optional(), targetId: z.string().regex(ID).optional(), cursor,
  }),
}), async (req, res) => { res.json(await ref.auditLog(req.validQuery)); });

router.get('/admin/jobs/failed', admin, async (_req, res) => { res.json(await ref.failedJobs()); });
router.post('/admin/jobs/:id/retry', admin, validate({ params: idParam }), async (req, res) => {
  res.json({ data: await ref.retryJob(req.user, req.params.id) });
});

module.exports = router;
