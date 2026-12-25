import { MODULES } from 'virtual:modules';
import { useQgcDerived } from '@/bridge/QgcState';
import { nativeChosen } from '@/ui/SyntheticSurface';
import { SYNTHETIC_VIEW } from '@/ui/SyntheticView';
import type { MapView } from './Module';

export type OfferedMapView = MapView & { readonly shown: boolean };

const mapViews = (): readonly MapView[] => MODULES.flatMap((module) => (module.mapView === null ? [] : [module.mapView]));

const showOnly = (view: MapView, on: boolean): void => {
  if (on) mapViews().filter((it) => it.action !== view.action).forEach((it) => it.show(false));
  view.show(on);
};

export const useMapViews = (): readonly OfferedMapView[] => {
  const views = mapViews().map((view) => ({ ...view, shown: view.useShown(), show: (on: boolean) => showOnly(view, on) }));
  return useQgcDerived(SYNTHETIC_VIEW, nativeChosen) ? views : [];
};

export const useShownMapView = (): OfferedMapView | null => useMapViews().find((it) => it.shown) ?? null;

export const showMapView = (action: string): void =>
  mapViews()
    .filter((it) => it.action === action)
    .forEach((it) => showOnly(it, true));
