/**
 * A sign-in contact: a Mongolian mobile number (+976 and 8 digits) or, while there is no SMS provider, an e-mail.
 * Normalized so the same person always gets the same target: "+97699112233", "name@example.mn".
 */
const { z } = require('zod');

const normalizePhone = (value) => {
  const digits = String(value ?? '').replace(/[\s()-]/g, '');
  const local = digits.replace(/^(\+?976)/, '');
  return /^[1-9]\d{7}$/.test(local) ? `+976${local}` : null;
};

const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/;
const normalizeEmail = (value) => {
  const email = String(value ?? '').trim().toLowerCase();
  return email.length <= 254 && EMAIL_RE.test(email) ? email : null;
};

/** { phone } or { email }, exactly one → { channel: 'sms' | 'email', target, phone, email }, or z.NEVER. */
const toContact = ({ phone: rawPhone, email: rawEmail }, ctx) => {
  if (rawPhone && rawEmail) {
    ctx.addIssue({ code: 'custom', path: ['phone'], message: 'Утас эсвэл имэйлийн аль нэгийг оруулна уу' });
    return z.NEVER;
  }
  if (rawPhone) {
    const phone = normalizePhone(rawPhone);
    if (phone) return { channel: 'sms', target: phone, phone, email: null };
    ctx.addIssue({ code: 'custom', path: ['phone'], message: 'Утасны дугаар 8 оронтой байна' });
    return z.NEVER;
  }
  if (rawEmail) {
    const email = normalizeEmail(rawEmail);
    if (email) return { channel: 'email', target: email, phone: null, email };
    ctx.addIssue({ code: 'custom', path: ['email'], message: 'Имэйл хаяг буруу байна' });
    return z.NEVER;
  }
  ctx.addIssue({ code: 'custom', path: ['phone'], message: 'Утасны дугаараа оруулна уу' });
  return z.NEVER;
};

/** zod: an object with a contact plus `shape`'s fields → { contact, ...those fields }. */
const withContact = (shape = {}) => z.object({
  phone: z.string().max(32).optional(),
  email: z.string().max(254).optional(),
  ...shape,
}).transform((value, ctx) => {
  const { phone, email, ...rest } = value;
  const contact = toContact({ phone, email }, ctx);
  return contact === z.NEVER ? z.NEVER : { ...rest, contact };
});

module.exports = { normalizePhone, normalizeEmail, withContact };
