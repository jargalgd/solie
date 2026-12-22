/** The API's shapes the web uses (api/openapi.yaml is the source). */

export type Image = { id: string; thumb: string; medium: string; large: string; width: number; height: number };

export type Condition = 'new' | 'like_new' | 'used' | 'repair';
export type Way = 'swap' | 'swap_sale' | 'sale' | 'offers' | 'free';
export type ListingStatus = 'draft' | 'active' | 'reserved' | 'swapped' | 'sold' | 'given' | 'closed' | 'hidden' | 'removed';

export type Card = {
  id: string;
  title: string;
  price: number | null;
  priceBefore?: number | null;
  isFree: boolean;
  acceptsSwap: boolean;
  acceptsSale: boolean;
  acceptsOffers: boolean;
  condition: Condition | null;
  status: ListingStatus;
  category: { id: string; slug: string; name: string };
  region: { id: string; name: string; parentName: string | null };
  image: Image | null;
  imageCount?: number;
  distanceM: number | null;
  publishedAt: string | null;
  bumpedAt: string | null;
  match?: { id: string; kind: 'want' | 'mutual' };
};

export type PublicUser = {
  id: string;
  displayName: string;
  avatar: string | null;
  region: { id: string; name: string } | null;
  rating: { average: number | null; count: number };
  dealsCount: number;
  deleted: boolean;
  /** GET /users/:id for a signed-in reader: they blocked this person */
  isBlocked?: boolean;
  createdAt: string;
};

export type Listing = Card & {
  body: string;
  attrs: Record<string, string | number>;
  images: Image[];
  approximate: boolean;
  owner: PublicUser;
  views: number;
  favorites: number;
  isMine: boolean;
  isFavorite: boolean;
  distanceFrom: { label: string; distanceM: number } | null;
  wantedBy: number | null;
  offers: { pending: number; price: number };
  myOffer: { id: string; kind: OfferKind; status: OfferStatus } | null;
  conversationId: string | null;
  createdAt: string;
  updatedAt: string;
  closedAt: string | null;
};

export type CategoryField = {
  key: string;
  label: string;
  type: 'text' | 'number' | 'select';
  options?: string[];
  required?: boolean;
  filter?: boolean;
  min?: number;
  max?: number;
  unit?: string;
};

export type Category = { id: string; slug: string; name: string; icon: string | null; hasCondition: boolean; fields: CategoryField[] };
export type CategoryRoot = Category & { children: Category[] };

export type Region = { id: string; parentId: string | null; level: number; kind: string; name: string; parentName?: string };

export type Place = {
  id: string;
  label: string;
  /** snapped (~300 m); the API answers it to the owner only */
  point: { lat: number; lng: number };
  region: { id: string; name: string; parentName: string | null } | null;
  radiusKm: number;
  notify: boolean;
  isDefault: boolean;
  createdAt: string;
};

export type Want = {
  id: string;
  text: string;
  category: { id: string; name: string } | null;
  maxPrice: number | null;
  bySwap: boolean;
  byBuy: boolean;
  byFree: boolean;
  place: { id: string; label: string; radiusKm: number } | null;
  region: { id: string; name: string } | null;
  status: 'active' | 'paused' | 'found';
  matches: number;
  createdAt: string;
};

export type Notification = {
  id: string;
  type: string;
  title: string;
  body: string;
  link: string;
  read: boolean;
  createdAt: string;
};

export type NotificationPrefs = {
  email: boolean;
  push: boolean;
  muted: string[];
  quietFrom: string;
  quietTo: string;
  dailyLimit: number;
  types: { type: string; label: string }[];
};

export type Page<T> = { data: T[]; next: string | null };

export const CONDITION_LABEL: Record<Condition, string> = {
  new: 'Шинэ',
  like_new: 'Шинэвтэр',
  used: 'Хэрэглэсэн',
  repair: 'Засвар хэрэгтэй',
};

export const WAY_LABEL: Record<Way, string> = {
  swap: 'Солино',
  swap_sale: 'Солино эсвэл зарна',
  sale: 'Зарна',
  offers: 'Үнэ санал болгоно',
  free: 'Үнэгүй өгнө',
};

export const RADII_KM = [0.5, 1, 3, 5, 10, 25, 50, 100] as const;

export type OfferKind = 'swap' | 'price' | 'free';
export type OfferStatus = 'pending' | 'accepted' | 'completed' | 'declined' | 'countered' | 'cancelled' | 'expired' | 'closed';
export type OfferAction = 'accept' | 'decline' | 'counter' | 'cancel' | 'confirm';

export type OfferVersion = { id: string; status: OfferStatus; madeBy: string; cash: number; cashPayerId: string | null; note: string; createdAt: string };

export type Offer = OfferVersion & {
  kind: OfferKind;
  side: 'owner' | 'buyer';
  listing: Card | null;
  items: { owner: Card[]; buyer: Card[] };
  owner: PublicUser;
  buyer: PublicUser;
  parentId: string | null;
  expiresAt: string;
  acceptedAt: string | null;
  completedAt: string | null;
  ownerConfirmed: boolean;
  buyerConfirmed: boolean;
  conversationId: string | null;
  actions: OfferAction[];
  history: OfferVersion[];
  myReview: { rating: number } | null;
  canReview: boolean;
  updatedAt: string;
};

/** What a person sends: items and money for a swap, an amount for a price offer, a note for a free request. */
export type OfferTerms = { itemIds?: string[]; cash?: { amount: number; payer: 'me' | 'them' }; amount?: number; note?: string };

export type Conversation = {
  id: string;
  role: 'owner' | 'buyer';
  listing: { id: string; title: string; status: ListingStatus; price: number | null; isFree: boolean; acceptsSwap: boolean; acceptsSale: boolean; acceptsOffers: boolean; image: string | null };
  other: PublicUser;
  lastMessage: { id: string; type: MessageType; text: string; mine: boolean } | null;
  unread: number;
  myReadId: string;
  otherReadId: string;
  lastMessageAt: string;
  openOffer?: { id: string; kind: OfferKind; status: OfferStatus } | null;
  blocked?: boolean;
  iBlocked?: boolean;
};

export type MessageType = 'text' | 'image' | 'offer' | 'system';

export type Message = {
  id: string;
  conversationId: string;
  senderId: string | null;
  clientId: string | null;
  type: MessageType;
  body: string;
  offer: { id: string; kind: OfferKind; status: OfferStatus; cash: number; cashPayerId: string | null; madeBy: string } | null;
  image: { thumb: string; large: string; width: number; height: number } | null;
  imageExpired: boolean;
  createdAt: string;
};

export const OFFER_STATUS_LABEL: Record<OfferStatus, string> = {
  pending: 'Хариу хүлээж буй', accepted: 'Тохирсон', completed: 'Дууссан', declined: 'Татгалзсан',
  countered: 'Өөр санал тавьсан', cancelled: 'Цуцалсан', expired: 'Хугацаа дууссан', closed: 'Бараа өөр хүнд очсон',
};

export const OFFER_KIND_LABEL: Record<OfferKind, string> = { swap: 'Солих санал', price: 'Үнийн санал', free: 'Үнэгүй хүсэлт' };

/* ---- phase 5: blocks, reports, reviews ---- */
export type ReportTarget = 'listing' | 'user' | 'conversation' | 'review';
export type ReportReason = 'prohibited' | 'fraud' | 'fake' | 'abuse' | 'spam' | 'other';
export const REPORT_REASON_LABEL: Record<ReportReason, string> = {
  prohibited: 'Хориотой бараа',
  fraud: 'Залилан',
  fake: 'Хуурамч, худал',
  abuse: 'Доромжлол, заналхийлэл',
  spam: 'Спам, давхардсан',
  other: 'Бусад',
};
export type Review = { id: string; rating: number; body: string; kind: OfferKind; listingTitle: string; from: PublicUser; createdAt: string };
