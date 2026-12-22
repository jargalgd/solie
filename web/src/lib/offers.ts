/**
 * Offers and chat from the browser (PLAN §6.4, §6.5). Every call is signed in.
 */
import { authRequest } from './session';
import { newKey } from './listings';
import type { Conversation, Message, Offer, OfferAction, OfferKind, OfferTerms, Page } from './types';

const page = async <T>(path: string): Promise<Page<T>> => {
  const answer = await authRequest<T[]>(path);
  return { data: answer.data, next: answer.next ?? null };
};
const q = (params: Record<string, string | null | undefined>) => {
  const s = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v) s.set(k, v);
  const text = s.toString();
  return text ? `?${text}` : '';
};

/** Sends an offer; the key keeps a retry from sending a second one. */
export const sendOffer = async (listingId: string, input: OfferTerms & { kind: OfferKind }, key = newKey()) => (await authRequest<Offer>(
  `/listings/${listingId}/offers`, { method: 'POST', body: input, headers: { 'Idempotency-Key': key } },
)).data;

export const counterOffer = async (id: string, input: OfferTerms, key = newKey()) => (await authRequest<Offer>(
  `/offers/${id}/counter`, { method: 'POST', body: input, headers: { 'Idempotency-Key': key } },
)).data;

export const offerStep = async (id: string, action: Exclude<OfferAction, 'counter'>) => (await authRequest<Offer>(`/offers/${id}/${action}`, { method: 'POST', body: {} })).data;
export const getOffer = async (id: string) => (await authRequest<Offer>(`/offers/${id}`)).data;
export const listOffers = (box: 'in' | 'out', state: 'open' | 'done', cursor?: string | null) => page<Offer>(`/offers${q({ box, state, cursor })}`);
export const listingOffers = (listingId: string, cursor?: string | null) => page<Offer>(`/listings/${listingId}/offers${q({ cursor })}`);

export const startChat = async (listingId: string) => (await authRequest<Conversation>(`/listings/${listingId}/conversation`, { method: 'POST', body: {} })).data;
export const listChats = (cursor?: string | null) => page<Conversation>(`/conversations${q({ cursor })}`);
export const getChat = async (id: string) => (await authRequest<Conversation>(`/conversations/${id}`)).data;
export const chatUnread = async () => (await authRequest<{ unread: number }>('/conversations/unread')).data.unread;
export const olderMessages = (id: string, before?: string | null) => page<Message>(`/conversations/${id}/messages${q({ before })}`);
export const messagesAfter = (id: string, after: string) => page<Message>(`/conversations/${id}/messages${q({ after })}`);
export const sendMessage = async (id: string, body: string, clientId: string) => (await authRequest<Message>(
  `/conversations/${id}/messages`, { method: 'POST', body: { clientId, body } },
)).data;
export const sendChatImage = async (id: string, file: File, clientId: string) => {
  const form = new FormData();
  form.append('clientId', clientId);
  form.append('file', file);
  return (await authRequest<Message>(`/conversations/${id}/images`, { method: 'POST', body: form })).data;
};
export const markChatRead = async (id: string, upTo: string) => (await authRequest<{ readId: string }>(
  `/conversations/${id}/read`, { method: 'POST', body: { upTo } },
)).data;
export const wsTicket = async () => (await authRequest<{ ticket: string; expiresIn: number }>('/ws-ticket', { method: 'POST', body: {} })).data;
