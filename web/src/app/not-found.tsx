import { Empty } from '@/components/ui/StateView';
import { ButtonLink } from '@/components/ui/Button';

export default function NotFound() {
  return <Empty title="Хуудас олдсонгүй" action={<ButtonLink href="/">Нүүр рүү</ButtonLink>} />;
}
