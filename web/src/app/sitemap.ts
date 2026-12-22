import type { MetadataRoute } from 'next';
import { serverCategories, serverGet } from '@/lib/serverApi';

const SITE = 'https://solie.mn';

/** PLAN N-09: the public pages, every category and the newest public listings (the API caps the list). */
export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const [tree, listings] = await Promise.all([serverCategories(), serverGet<{ id: string; updatedAt: string }[]>('/sitemap/listings')]);
  const fixed = ['', '/free', '/terms', '/privacy', '/rules'].map((p) => ({ url: `${SITE}${p}`, changeFrequency: 'daily' as const, priority: p ? 0.5 : 1 }));
  const categories = (tree || []).flatMap((root) => [root, ...root.children]).map((c) => ({ url: `${SITE}/c/${c.slug}`, changeFrequency: 'daily' as const, priority: 0.7 }));
  const items = (listings || []).map((l) => ({ url: `${SITE}/item/${l.id}`, lastModified: l.updatedAt, changeFrequency: 'weekly' as const, priority: 0.6 }));
  return [...fixed, ...categories, ...items];
}
