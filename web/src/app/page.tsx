import { Suspense } from 'react';
import Browser from '@/features/browse/Browser';
import CategoryTiles, { CategoryTilesFallback } from '@/features/browse/CategoryTiles';
import { SearchHeroShell } from '@/features/browse/SearchHero';
import { serverPopular } from '@/lib/serverApi';
import s from './home.module.css';

const HERO = {
  title: 'Ойр хавьдаа солилц',
  lead: 'Хэрэггүй болсон зүйлээ соль, зар, эсвэл үнэгүй өг.',
  // what people look for until enough searches are counted (GET /search/popular); real ones come first
  suggestions: ['дугуй', 'хүүхдийн тэрэг', 'утас', 'ноутбук', 'буйдан', 'хөргөгч', 'ном', 'тоглоом'],
};

const SHOWN = 8;

/** The most searched words first, then the fixed list, eight in all. */
async function HomeBrowser({ below }: { below: React.ReactNode }) {
  const popular = await serverPopular();
  const suggestions = [...new Set([...popular, ...HERO.suggestions])].slice(0, SHOWN);
  return <Browser hero={{ ...HERO, suggestions, below }} />;
}

/** Home (PLAN §9): the search first and large, «Үнэгүй» and the categories, then the listings. */
export default function HomePage() {
  const tiles = (
    <Suspense fallback={<CategoryTilesFallback />}>
      <CategoryTiles />
    </Suspense>
  );
  return (
    <div className={s.page}>
      <Suspense fallback={<><SearchHeroShell {...HERO} />{tiles}</>}>
        <HomeBrowser below={tiles} />
      </Suspense>
    </div>
  );
}
