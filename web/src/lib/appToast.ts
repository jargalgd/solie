/**
 * Short notices («Хадгалагдлаа», «Алдаа гарлаа»), drawn by AppToastHost (mounted once in the root layout).
 * Copied from Webmix src/lib/appToast.ts.
 */
export type AppToastTone = 'success' | 'error' | 'info';

export type AppToastItem = {
  id: number;
  text: string;
  tone: AppToastTone;
  action?: { label: string; onClick: () => void };
};

type Options = {
  tone?: AppToastTone;
  action?: AppToastItem['action'];
  /** ms on screen; 0 = until closed (default: 3 s, an error at least 6 s) */
  duration?: number;
};

export const SAVED_TEXT = 'Хадгалагдлаа';

type Listener = (items: AppToastItem[]) => void;
// kept on globalThis: a hot reload in development makes the module anew, the host keeps listening to this store
type Store = { items: AppToastItem[]; nextId: number; listeners: Set<Listener> };
const host = globalThis as typeof globalThis & { __solieToast?: Store };
const store: Store = (host.__solieToast ??= { items: [], nextId: 1, listeners: new Set() });
const emit = () => store.listeners.forEach((listener) => listener(store.items));

export const subscribeAppToasts = (listener: Listener) => {
  store.listeners.add(listener);
  listener(store.items);
  return () => { store.listeners.delete(listener); };
};

export const dismissAppToast = (id: number) => {
  store.items = store.items.filter((item) => item.id !== id);
  emit();
};

/** Shows a notice; the same text and tone already on screen is not doubled. */
export const appToast = (text: string, options: Options = {}): number => {
  const tone = options.tone ?? 'success';
  const same = store.items.find((item) => item.text === text && item.tone === tone);
  if (same) dismissAppToast(same.id);
  const id = store.nextId++;
  store.items = [...store.items, { id, text, tone, action: options.action }].slice(-3);
  emit();
  const duration = options.duration ?? (tone === 'error' ? Math.max(6000, text.length * 60) : 3000);
  if (duration > 0 && typeof window !== 'undefined') window.setTimeout(() => dismissAppToast(id), duration);
  return id;
};

export const toastSaved = () => appToast(SAVED_TEXT);
export const toastError = (error: unknown) => appToast(error instanceof Error ? error.message : 'Алдаа гарлаа', { tone: 'error' });
