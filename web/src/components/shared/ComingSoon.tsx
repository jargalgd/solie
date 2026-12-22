import { Empty } from '@/components/ui/StateView';
import { ButtonLink } from '@/components/ui/Button';

/** A place in the menu whose screen comes in a later phase. */
export default function ComingSoon({ title }: { title: string }) {
  return (
    <Empty title={title} action={<ButtonLink href="/" variant="ghost">Нүүр рүү</ButtonLink>}>
      Энэ хэсэг удахгүй нээгдэнэ.
    </Empty>
  );
}
