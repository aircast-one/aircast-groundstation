import { Module } from '../Module';
import { Map3d, useMap3dShown } from './Map3d';
import { Map3dView, map3dToggleLabel, map3dToggleText } from './Map3dView';

export const module = Module({
  name: 'map3d',
  mapView: {
    action: 'Look3d',
    title: '3D view',
    detail: 'Terrain and buildings around the aircraft, and its height above the ground',
    toggleText: map3dToggleText,
    toggleLabel: map3dToggleLabel,
    useShown: useMap3dShown,
    show: Map3d.show,
    Pane: Map3dView,
  },
});
