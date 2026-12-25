import { Module } from '../Module';
import { GcsBatteryCell, useRememberGcsBattery } from './GcsBatteryIndicator';

const useGcsBatteryCell = () => {
  const reading = useRememberGcsBattery();
  return reading === null ? null : <GcsBatteryCell reading={reading} />;
};

export const module = Module({
  name: 'gcsbattery',
  indicators: [{ key: 'gcsBattery', after: 'rtk', standalone: true, useCell: useGcsBatteryCell }],
});
