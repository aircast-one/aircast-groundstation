import { Module } from '../Module';
import { TrafficBanner } from './TrafficBanner';
import { TRAFFIC_LAYER, TRAFFIC_SOURCE, installTrafficLayer, readTraffic, scaleTraffic } from './TrafficLayer';
import { TRAFFIC_SHEET } from './TrafficView';

export const module = Module({
  name: 'traffic',
  Banner: TrafficBanner,
  overlays: [{ source: TRAFFIC_SOURCE, layer: TRAFFIC_LAYER, sheet: TRAFFIC_SHEET, read: readTraffic, install: installTrafficLayer, scale: scaleTraffic }],
  sheets: [TRAFFIC_SHEET],
  pages: [{ page: 'ADSB Server', after: null, title: 'ADS-B server', group: 'Safety', icon: 'ic_navigation', inline: true }],
  labels: new Map([
    ['adsbServerConnectEnabled', 'Show nearby aircraft (ADS-B)'],
    ['adsbServerHostAddress', 'ADS-B server address'],
    ['adsbServerPort', 'ADS-B server port'],
  ]),
});
