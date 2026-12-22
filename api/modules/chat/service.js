/**
 * Chat (PLAN §6.5): a conversation per (listing, buyer). A message is written to the database first, then the
 * other side's sockets get a signal. A person who is not looking at this chat gets one notification until they read.
 * Offers write their cards and the system lines here (post()), inside their own transaction.
 */
const fs = require('fs');
const { getPool } = require('../../config/db');
const { env } = require('../../config/env');
const { withTransaction } = require('../../core/tx');
const { notFound, forbidden, badRequest, AppError } = require('../../core/errors');
const usersRepo = require('../users/repo');
const listingsRepo = require('../listings/repo');
const offersRepo = require('../offers/repo');
const { blockedBetween, hasBlocked } = require('../safety/repo');
const { notify } = require('../notifications/service');
const { saveChatImage, removeChatImageFiles, chatImagePath } = require('../images/process');
const repo = require('./repo');
const hub = require('./hub');
const { toMessage, toConversation } = require('./view');

const PAGE = 20;
const MESSAGES = 30;
const CATCH_UP = 200;

const otherOf = (conv, userId) => (String(conv.owner_id) === String(userId) ? conv.buyer_id : conv.owner_id);

const mustBeIn = async (db, id, userId, opts) => {
  const conv = await repo.findMine(db, id, userId, opts);
  if (!conv) throw notFound('Яриа олдсонгүй', 'CONVERSATION_NOT_FOUND');
  return conv;
};

/** One conversation as `userId` sees it. */
const view = async (db, conv, userId) => {
  const row = await repo.summary(db, userId, conv.id);
  const other = await usersRepo.findById(db, otherOf(conv, userId));
  const open = await offersRepo.openOf(db, conv.listing_id, conv.buyer_id);
  const otherId = otherOf(conv, userId);
  // blocked: nobody can write here any more; iBlocked: I did it (the screen offers to lift it)
  const blocked = await blockedBetween(db, conv.owner_id, conv.buyer_id);
  const iBlocked = blocked && await hasBlocked(db, userId, otherId);
  return toConversation(row, userId, other, {
    openOffer: open ? { id: String(open.id), kind: open.kind, status: open.status } : null, blocked, iBlocked,
  });
};

/**
 * Adds a message inside the caller's transaction and queues the signals. `signals` from hub.later().
 * Used by send() and by the offer steps (offer cards, system lines).
 */
const post = async (db, conv, { senderId = null, clientId = null, type, body = '', offerId = null, image = null }, signals) => {
  const { row, created } = await repo.insert(db, {
    conversationId: conv.id, senderId, clientId, type, body, offerId,
    imageFile: image?.name, imageWidth: image?.width, imageHeight: image?.height,
  });
  const message = toMessage(row);
  if (created) {
    for (const userId of [conv.owner_id, conv.buyer_id]) {
      signals.push(userId, { type: 'message', conversationId: String(conv.id), message });
    }
    // offer steps make their own notification; a chat message makes one unless the person is looking at it
    if (senderId && (type === 'text' || type === 'image')) {
      const to = otherOf(conv, senderId);
      if (!hub.isViewing(to, conv.id)) {
        const sender = await usersRepo.findById(db, senderId);
        const readId = String(to) === String(conv.owner_id) ? conv.owner_read_id : conv.buyer_read_id;
        await notify(db, {
          userId: to,
          type: 'message',
          data: { conversationId: String(conv.id), from: sender?.display_name || '', preview: type === 'image' ? 'Зураг' : body.slice(0, 80) },
          // one per conversation until the person reads it
          dedupeKey: `message:${conv.id}:${readId}`,
        });
      }
    }
  }
  return { message, created };
};

/** The buyer opens (or reopens) a chat about a listing. */
const start = (userId, listingId) => withTransaction(async (db) => {
  const listing = await listingsRepo.findById(db, listingId);
  if (!listing || !['active', 'reserved'].includes(listing.status)) throw notFound('Зар олдсонгүй', 'LISTING_NOT_FOUND');
  if (String(listing.user_id) === String(userId)) throw badRequest('Өөрийн зард бичих боломжгүй', 'OWN_LISTING');
  if (await blockedBetween(db, userId, listing.user_id)) throw forbidden('Энэ хүнтэй холбогдох боломжгүй', 'BLOCKED');
  const conv = await repo.ensure(db, { listingId, ownerId: listing.user_id, buyerId: userId });
  return view(db, conv, userId);
});

const list = async (userId, cursor) => {
  const db = getPool();
  const rows = await repo.page(db, userId, cursor, PAGE + 1);
  const shown = rows.slice(0, PAGE);
  const others = new Map();
  for (const id of new Set(shown.map((r) => String(r.other_id)))) others.set(id, await usersRepo.findById(db, id));
  const data = shown.map((r) => toConversation(r, userId, others.get(String(r.other_id))));
  const last = shown[shown.length - 1];
  return { data, next: rows.length > PAGE ? { at: new Date(last.last_message_at).toISOString(), id: String(last.id) } : null };
};

const get = async (userId, id) => {
  const db = getPool();
  return view(db, await mustBeIn(db, id, userId), userId);
};

const unread = async (userId) => ({ unread: await repo.unreadTotal(getPool(), userId) });

/** ?before=<id> pages back (30 at a time); ?after=<id> catches up after a reconnect. Oldest first either way. */
const messages = async (userId, id, { before, after }) => {
  const db = getPool();
  await mustBeIn(db, id, userId);
  if (after !== undefined) {
    const rows = await repo.after(db, id, after, CATCH_UP + 1);
    return { data: rows.slice(0, CATCH_UP).map(toMessage), next: rows.length > CATCH_UP ? String(rows[CATCH_UP - 1].id) : null };
  }
  const rows = await repo.before(db, id, before ?? null, MESSAGES + 1);
  const page = rows.slice(0, MESSAGES);
  return { data: page.reverse().map(toMessage), next: rows.length > MESSAGES ? String(page[0].id) : null };
};

const checkSender = async (db, conv, userId) => {
  if (await blockedBetween(db, conv.owner_id, conv.buyer_id)) throw forbidden('Энэ хүнтэй холбогдох боломжгүй', 'BLOCKED');
  const other = await usersRepo.findById(db, otherOf(conv, userId));
  if (!other || other.status === 'deleted') throw new AppError(410, 'USER_GONE', 'Энэ хүн бүртгэлээ устгасан');
};

const send = async (userId, id, { clientId, body }) => {
  const signals = hub.later();
  const result = await withTransaction(async (db) => {
    const conv = await mustBeIn(db, id, userId, { lock: true });
    await checkSender(db, conv, userId);
    return post(db, conv, { senderId: userId, clientId, type: 'text', body }, signals);
  });
  signals.flush();
  return result;
};

/** A picture into a chat: re-encoded without metadata, kept privately for 30 days (PLAN §4.7). */
const sendImage = async (userId, id, { clientId, buffer }) => {
  const db = getPool();
  await checkSender(db, await mustBeIn(db, id, userId), userId);
  let saved;
  try {
    saved = await saveChatImage(buffer, env().filesDir);
  } catch (error) {
    if (error.reason) throw badRequest(error.reason, 'IMAGE_INVALID', { fields: { file: error.reason } });
    throw error;
  }
  const signals = hub.later();
  try {
    const result = await withTransaction(async (tx) => {
      const conv = await mustBeIn(tx, id, userId, { lock: true });
      return post(tx, conv, { senderId: userId, clientId, type: 'image', image: saved }, signals);
    });
    if (!result.created) await removeChatImageFiles(env().filesDir, saved.name);
    signals.flush();
    return result;
  } catch (error) {
    await removeChatImageFiles(env().filesDir, saved.name);
    throw error;
  }
};

const markRead = async (userId, id, upTo) => {
  const db = getPool();
  const conv = await mustBeIn(db, id, userId);
  const readId = await repo.markRead(db, id, userId, upTo);
  hub.send(otherOf(conv, userId), { type: 'read', conversationId: String(id), readId, by: String(userId) });
  hub.send(userId, { type: 'read', conversationId: String(id), readId, by: String(userId) });
  return { readId };
};

/** The file of a chat picture, for a member of the conversation only. */
const imageFile = async (userId, messageId, size) => {
  const db = getPool();
  const row = await repo.messageById(db, messageId);
  if (!row || !await repo.findMine(db, row.conversation_id, userId)) throw notFound('Зураг олдсонгүй', 'IMAGE_NOT_FOUND');
  if (!row.image_file) {
    if (row.image_deleted_at) throw new AppError(410, 'IMAGE_EXPIRED', 'Зургийн хугацаа дууссан');
    throw notFound('Зураг олдсонгүй', 'IMAGE_NOT_FOUND');
  }
  const file = chatImagePath(env().filesDir, row.image_file, size);
  if (!fs.existsSync(file)) throw notFound('Зураг олдсонгүй', 'IMAGE_NOT_FOUND');
  return file;
};

module.exports = { start, list, get, unread, messages, send, sendImage, markRead, imageFile, post, mustBeIn };
