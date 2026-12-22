import {
  Baby, Car, Dumbbell, Gem, Gift, House, Laptop, Package, PawPrint, Shirt, Smartphone, Sofa, Sparkles, Tv, Wrench,
  type LucideIcon,
} from 'lucide-react';

/** Category icon names stored by the API (categories.icon) → the drawing. Unknown names fall back to a box. */
const ICONS: Record<string, LucideIcon> = {
  smartphone: Smartphone, laptop: Laptop, tv: Tv, sofa: Sofa, baby: Baby, shirt: Shirt, dumbbell: Dumbbell, gem: Gem,
  wrench: Wrench, sparkles: Sparkles, car: Car, house: House, 'paw-print': PawPrint, package: Package, gift: Gift,
};

export default function CategoryIcon({ name, size = 30 }: { name: string | null; size?: number }) {
  const Icon = (name && ICONS[name]) || Package;
  return <Icon size={size} strokeWidth={1.75} aria-hidden />;
}
