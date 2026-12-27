import type { FeatureCollection } from 'geojson';
import type { Map as MapLibreMap } from 'maplibre-gl';
import type { ComponentType, ReactNode } from 'react';
import type { DrawableName } from '@/res/drawables';
import type { AnalyzePage } from '@/ui/AnalyzeScreen';
import type { SettingsGroup } from '@/ui/SettingsScreen';

export type MapOverlay = {
  readonly source: string;
  readonly layer: string;
  readonly sheet: string;
  readonly read: () => Promise<FeatureCollection>;
  readonly install: (style: MapLibreMap) => void;
  readonly scale: (style: MapLibreMap, pip: boolean) => void;
};

export type ModulePage = {
  readonly page: string;
  readonly after: string | null;
  readonly title: string;
  readonly group: SettingsGroup['name'];
  readonly icon: DrawableName;
  readonly inline: boolean;
};

export type ModuleScreen = {
  readonly page: string;
  readonly summary: string;
  readonly keywords: string;
  readonly newDrone: string;
  readonly Screen: ComponentType<{ className?: string }>;
};

export type AnalyzeTool = AnalyzePage & {
  readonly after: string;
  readonly Screen: ComponentType;
  readonly useLiveText: () => string | null;
};

export type View3d = {
  readonly useEnabled: () => boolean | null;
  readonly Pane: ComponentType<{ className?: string }>;
};

export type MapPaneProps = {
  readonly className: string;
  readonly bottomInsetPx: number;
  readonly logoEndInsetPx: number | null;
  readonly onMapClick: (latitude: number, longitude: number) => void;
  readonly onRefused: (reason: string) => void;
};

export type MapView = {
  readonly action: string;
  readonly title: string;
  readonly detail: string;
  readonly toggleText: (shown: boolean) => string;
  readonly toggleLabel: (shown: boolean) => string;
  readonly useShown: () => boolean;
  readonly show: (on: boolean) => void;
  readonly Pane: ComponentType<MapPaneProps>;
};

export type CloudFieldsProps = {
  readonly apiBase: string;
  readonly deviceId: string;
  readonly showErrors: boolean;
  readonly onApiBase: (value: string) => void;
  readonly onDeviceId: (value: string) => void;
};

export type CloudLink = {
  readonly service: string;
  readonly title: string;
  readonly detail: string;
  readonly about: string;
  readonly name: string;
  readonly server: string;
  readonly offered: () => Promise<boolean>;
  readonly valid: (apiBase: string, deviceId: string) => boolean;
  readonly create: (name: string, apiBase: string, deviceId: string) => Promise<boolean>;
  readonly Fields: ComponentType<CloudFieldsProps>;
};

export type ModuleIndicator = {
  readonly key: string;
  readonly after: string;
  readonly standalone: boolean;
  readonly useCell: () => ReactNode;
};

export type Module = {
  readonly name: string;
  readonly Banner: ComponentType<{ className?: string }> | null;
  readonly overlays: readonly MapOverlay[];
  readonly sheets: readonly string[];
  readonly pages: readonly ModulePage[];
  readonly labels: ReadonlyMap<string, string>;
  readonly screens: readonly ModuleScreen[];
  readonly sections: ReadonlyMap<string, ComponentType<{ onWrite: () => void }>>;
  readonly headers: ReadonlyMap<string, ComponentType<{ onWrite: () => void }>>;
  readonly tools: readonly AnalyzeTool[];
  readonly view3d: View3d | null;
  readonly mapView: MapView | null;
  readonly cloudLink: CloudLink | null;
  readonly indicators: readonly ModuleIndicator[];
};

export const Module = (fields: Pick<Module, 'name'> & Partial<Module>): Module => ({
  Banner: null,
  overlays: [],
  sheets: [],
  pages: [],
  labels: new Map(),
  screens: [],
  sections: new Map(),
  headers: new Map(),
  tools: [],
  view3d: null,
  mapView: null,
  cloudLink: null,
  indicators: [],
  ...fields,
});
