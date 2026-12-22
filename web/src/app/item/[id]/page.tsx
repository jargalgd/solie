import { Suspense } from 'react';
import type { Metadata } from 'next';
import { Loading } from '@/components/ui/StateView';
import ItemView from '@/features/item/ItemView';
import { priceLine } from '@/lib/listingText';
import { serverCategories, serverListing } from '@/lib/serverApi';

/** A listing, drawn on the server for search engines and link previews (PLAN N-09); the browser adds the rest. */
export async function generateMetadata({ params }: PageProps<'/item/[id]'>): Promise<Metadata> {
  const listing = await serverListing((await params).id);
  if (!listing) return { title: 'Зар', robots: { index: false } };
  const description = `${priceLine(listing)} · ${listing.region.name}. ${listing.body.slice(0, 140)}`;
  return {
    title: listing.title,
    description,
    openGraph: {
      title: listing.title,
      description,
      type: 'article',
      images: listing.images[0] ? [{ url: listing.images[0].large, width: listing.images[0].width, height: listing.images[0].height }] : [],
    },
  };
}

async function Item({ params }: { params: PageProps<'/item/[id]'>['params'] }) {
  const { id } = await params;
  const [listing, tree] = await Promise.all([serverListing(id), serverCategories()]);
  const fields = (tree || []).flatMap((r) => r.children).find((c) => c.id === listing?.category.id)?.fields || [];
  // a draft or hidden listing is not public: the owner's browser loads it with the token
  return <ItemView initial={listing} id={id} fields={fields} />;
}

export default function ItemPage({ params }: PageProps<'/item/[id]'>) {
  return (
    <Suspense fallback={<Loading />}>
      <Item params={params} />
    </Suspense>
  );
}
