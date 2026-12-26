import { Module } from '../Module';
import { GpsResilienceCell } from './GpsResilienceIndicator';

export const module = Module({
  name: 'gpsresilience',
  indicators: [{ key: 'gpsResilience', after: 'remoteId', standalone: false, useCell: () => <GpsResilienceCell /> }],
});
