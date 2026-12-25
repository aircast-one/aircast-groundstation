import { Module } from '../Module';
import { GeoTagScreen } from './GeoTagScreen';

export const module = Module({
  name: 'geotag',
  tools: [
    {
      name: 'GeoTag',
      after: 'LogDownload',
      label: 'Geotag images',
      description: 'Match photos to the flight log',
      section: 'FlightData',
      icon: 'ic_photo_camera',
      requiresVehicle: false,
      Screen: GeoTagScreen,
      useLiveText: () => null,
    },
  ],
});
