/** GET /config, once per page load (PLAN §8.2): the pilot limits the screens mention. */
import { request } from './api';

export type Pilot = { regions: { id: string; name: string }[]; categories: { slug: string; name: string }[] } | null;
export type PublicConfig = { pilot: Pilot; radiiKm: number[]; pageSize: number };

let pending: Promise<PublicConfig | null> | null = null;
export const getConfig = () => {
  pending ||= request<PublicConfig>('/config').then((a) => a.data).catch(() => { pending = null; return null; });
  return pending;
};

/** «Улаанбаатар» · «Улаанбаатар, Хүүхдийн бараа» — null when there is no pilot. */
export const pilotText = (pilot: Pilot) => {
  if (!pilot) return null;
  const where = pilot.regions.map((r) => r.name).join(', ');
  const what = pilot.categories.map((c) => c.name).join(', ');
  if (!where && !what) return null;
  return { where, what };
};
