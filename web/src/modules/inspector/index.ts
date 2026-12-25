import { useMemo } from 'react';
import { useQgcPath } from '@/bridge/QgcState';
import { Module } from '../Module';
import { INSPECTOR_VIEW, InspectorScreen, inspectorRateText } from './InspectorScreen';

const useRateText = (): string | null => {
  const view = useQgcPath(INSPECTOR_VIEW);
  return useMemo(() => inspectorRateText(view), [view]);
};

export const module = Module({
  name: 'inspector',
  tools: [
    {
      name: 'Inspector',
      after: 'Vibration',
      label: 'MAVLink inspector',
      description: 'Live message rates and field values',
      section: 'Live',
      icon: 'ic_analytics',
      requiresVehicle: true,
      Screen: InspectorScreen,
      useLiveText: useRateText,
    },
  ],
});
