/**
 * Own account and public profiles (F-02, F-03).
 */
const { getPool } = require('../../config/db');
const { withTransaction } = require('../../core/tx');
const { badRequest, forbidden, notFound } = require('../../core/errors');
const repo = require('./repo');

/** Deleting needs a fresh sign-in: someone who picks up an unlocked phone cannot delete the account. */
const REAUTH_MINUTES = 15;

const getMe = async (userId) => repo.toMe(await repo.findById(getPool(), userId));

const updateMe = async (userId, changes) => {
  if (changes.regionId !== undefined && changes.regionId !== null) {
    if (!(await repo.regionIsDistrict(getPool(), changes.regionId))) {
      throw badRequest('Сум / дүүрэг олдсонгүй', 'VALIDATION', { fields: { regionId: 'Сум / дүүрэг сонгоно уу' } });
    }
  }
  return repo.toMe(await repo.updateProfile(getPool(), userId, changes));
};

const deleteMe = async (user) => {
  const age = Date.now() - new Date(user.sessionCreatedAt).getTime();
  if (age > REAUTH_MINUTES * 60 * 1000) {
    throw forbidden('Бүртгэлээ устгахын өмнө дахин нэвтэрнэ үү', 'REAUTH_REQUIRED');
  }
  await withTransaction(async (client) => {
    // open offers end first, so reserved listings are free again (then closed with the rest)
    await require('../offers/repo').dropAllOf(client, user.id);
    await repo.anonymize(client, user.id);
  });
  return { deleted: true };
};

/**
 * Someone's profile. Gone for a viewer they blocked, and for anyone when the admin closed the account;
 * `isBlocked` says the viewer blocked them (so the screen offers to lift it).
 */
const getPublic = async (id, viewerId) => {
  const db = getPool();
  const row = await repo.findById(db, id);
  if (!row || row.status === 'blocked') throw notFound('Хэрэглэгч олдсонгүй', 'USER_NOT_FOUND');
  const safety = require('../safety/repo');
  if (viewerId && String(viewerId) !== String(id) && await safety.hasBlocked(db, id, viewerId)) {
    throw notFound('Хэрэглэгч олдсонгүй', 'USER_NOT_FOUND');
  }
  const isBlocked = Boolean(viewerId && await safety.hasBlocked(db, viewerId, id));
  return { ...repo.toPublic(row), isBlocked };
};

module.exports = { getMe, updateMe, deleteMe, getPublic, REAUTH_MINUTES };
