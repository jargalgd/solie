import { Suspense } from 'react';
import type { Metadata } from 'next';
import Link from 'next/link';
import { notFound } from 'next/navigation';
import { Loading } from '@/components/ui/StateView';
import Browser from '@/features/browse/Browser';
import { serverCategories } from '@/lib/serverApi';
import s from './category.module.css';

const find = async (slug: string) => {
  const tree = (await serverCategories()) || [];
  for (const root of tree) {
    if (root.slug === slug) return { category: root, root, children: root.children };
    const child = root.children.find((c) => c.slug === slug);
    if (child) return { category: child, root, children: root.children };
  }
  return null;
};

export async function generateMetadata({ params }: PageProps<'/c/[slug]'>): Promise<Metadata> {
  const found = await find((await params).slug);
  return found ? { title: found.category.name } : { title: 'Ангилал олдсонгүй' };
}

async function Category({ params }: { params: PageProps<'/c/[slug]'>['params'] }) {
  const found = await find((await params).slug);
  if (!found) notFound();
  const { category, root, children } = found;
  return (
    <>
      <nav aria-label="Дэд ангилал" className={s.subs}>
        <Link href={`/c/${root.slug}`} className={category.id === root.id ? s.on : s.sub}>{root.name}: бүгд</Link>
        {children.map((c) => <Link key={c.id} href={`/c/${c.slug}`} className={category.id === c.id ? s.on : s.sub}>{c.name}</Link>)}
      </nav>
      <Browser categoryId={category.id} categoryName={category.name} heading={category.name} />
    </>
  );
}

export default function CategoryPage({ params }: PageProps<'/c/[slug]'>) {
  return (
    <Suspense fallback={<Loading />}>
      <Category params={params} />
    </Suspense>
  );
}
