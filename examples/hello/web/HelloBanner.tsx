import { useMemo } from 'react';
import { optText } from '@/bridge/Json';
import { useQgcPath } from '@/bridge/QgcState';
import { Surface, Text } from '@/m3';

export const HelloBanner = ({ className }: { className?: string }) => {
  const view = useQgcPath('view.hello');
  const text = useMemo(() => optText(view, 'text'), [view]);
  return text === '' ? null : (
    <Surface className={`p-[13px] ${className ?? ''}`}>
      <Text>{text}</Text>
    </Surface>
  );
};
