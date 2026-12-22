/**
 * Chat answers. Pictures in a chat are private: their address is the API's own, which checks the person
 * (GET /messages/:id/image), never /files.
 */
const { imageUrls } = require('../images/process');
const { toPublic } = require('../users/repo');

const money = (v) => (v === null || v === undefined ? null : Number(v));

const toMessage = (row) => ({
  id: String(row.id),
  conversationId: String(row.conversation_id),
  senderId: row.sender_id === null ? null : String(row.sender_id),
  clientId: row.client_id || null,
  type: row.type,
  body: row.body,
  offer: row.offer_id ? {
    id: String(row.offer_id),
    kind: row.offer_kind,
    status: row.offer_status,
    cash: money(row.offer_cash),
    cashPayerId: row.offer_cash_payer ? String(row.offer_cash_payer) : null,
    madeBy: String(row.offer_made_by),
  } : null,
  image: row.image_file ? {
    thumb: `/api/v1/messages/${row.id}/image?size=t`,
    large: `/api/v1/messages/${row.id}/image?size=l`,
    width: row.image_width,
    height: row.image_height,
  } : null,
  imageExpired: Boolean(row.image_deleted_at),
  createdAt: row.created_at,
});

const PREVIEW = { image: 'Зураг', offer: 'Санал', system: '' };

/** A conversation in the list or at the top of the chat screen, as `userId` sees it. */
const toConversation = (row, userId, other, extra = {}) => {
  const mine = String(row.owner_id) === String(userId) ? 'owner' : 'buyer';
  return {
    id: String(row.id),
    role: mine,
    listing: {
      id: String(row.listing_id),
      title: row.listing_title,
      status: row.listing_status,
      price: money(row.listing_price),
      isFree: row.listing_free,
      acceptsSwap: row.listing_swap,
      acceptsSale: row.listing_sale,
      acceptsOffers: row.listing_offers,
      image: row.listing_image ? imageUrls(row.listing_image, null, null).thumb : null,
    },
    other: toPublic(other),
    lastMessage: row.last_id ? {
      id: String(row.last_id),
      type: row.last_type,
      text: row.last_type === 'text' || row.last_type === 'system' ? String(row.last_body).slice(0, 120) : PREVIEW[row.last_type],
      mine: String(row.last_sender) === String(userId),
    } : null,
    unread: Number(row.unread || 0),
    myReadId: String(mine === 'owner' ? row.owner_read_id : row.buyer_read_id),
    otherReadId: String(mine === 'owner' ? row.buyer_read_id : row.owner_read_id),
    lastMessageAt: row.last_message_at,
    ...extra,
  };
};

module.exports = { toMessage, toConversation };
