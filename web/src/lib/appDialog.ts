/**
 * One popup for alerts and confirmations, drawn by AppDialogHost (mounted once in the root layout). Use these
 * instead of window.alert / window.confirm. Copied from Webmix src/lib/appDialog.ts (no password kind).
 */
export type AppDialogTone = 'info' | 'success' | 'warning' | 'error' | 'danger';

export type AppDialogRequest = {
  id: number;
  kind: 'alert' | 'confirm';
  title: string;
  message: string;
  tone: AppDialogTone;
  confirmLabel: string;
  cancelLabel: string;
  resolve: (confirmed: boolean) => void;
};

type DialogOptions = { title?: string; tone?: AppDialogTone; confirmLabel?: string };
type Listener = (queue: AppDialogRequest[]) => void;

let queue: AppDialogRequest[] = [];
let nextId = 1;
let hostCount = 0;
const listeners = new Set<Listener>();
const emit = () => listeners.forEach((listener) => listener(queue));

export const subscribeAppDialogs = (listener: Listener) => {
  listeners.add(listener);
  listener(queue);
  return () => { listeners.delete(listener); };
};

export const registerAppDialogHost = () => {
  hostCount += 1;
  return () => { hostCount = Math.max(0, hostCount - 1); };
};

export const settleAppDialog = (id: number, confirmed: boolean) => {
  const request = queue.find((item) => item.id === id);
  if (!request) return;
  queue = queue.filter((item) => item.id !== id);
  emit();
  request.resolve(confirmed);
};

export const CONFIRM_YES = 'Тийм';
export const CONFIRM_CANCEL = 'Цуцлах';

const TITLES: Record<AppDialogTone, string> = {
  info: 'Мэдээлэл', success: 'Амжилттай', warning: 'Анхаар', error: 'Алдаа', danger: 'Итгэлтэй байна уу?',
};

const open = (kind: AppDialogRequest['kind'], message: string, options: DialogOptions) => new Promise<boolean>((resolve) => {
  const tone = options.tone ?? (kind === 'confirm' ? 'danger' : 'info');
  queue = [...queue, {
    id: nextId++,
    kind,
    title: options.title ?? TITLES[tone],
    message,
    tone,
    confirmLabel: options.confirmLabel ?? (kind === 'confirm' ? CONFIRM_YES : 'Ойлголоо'),
    cancelLabel: CONFIRM_CANCEL,
    resolve,
  }];
  emit();
});

export const appAlert = async (message: string, options: DialogOptions = {}) => {
  if (!hostCount) { window.alert(message); return; }
  await open('alert', message, options);
};

export const appConfirm = async (message: string, options: DialogOptions = {}) => {
  if (!hostCount) return window.confirm(message);
  return open('confirm', message, options);
};
