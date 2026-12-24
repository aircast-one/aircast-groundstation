import { type Json, isJson, jsonObjects, jsonStrings, optBoolean, optDouble, optInt, optJSONArray, optText } from '@/bridge/Json';
import { Qgc } from '@/bridge/Qgc';
import { readStored, writeStored } from '@/ui/DeviceConnect';
import { DeviceLevel } from '@/ui/DeviceLevel';

export type SharedPeriod = { readonly camera: string; readonly from: string; readonly to: string };

export const laneKeys = (saved: readonly string[] | null, defaults: readonly string[]): readonly string[] => saved ?? defaults;

export const toggled = (keys: readonly string[], key: string): readonly string[] => (keys.includes(key) ? keys.filter((it) => it !== key) : [...keys, key]);

const lanesKey = (extension: string): string => `lanes-${extension}`;

export const storedLanes = (extension: string): readonly string[] | null => {
  const raw = readStored(lanesKey(extension));
  return raw === null ? null : raw.split(',').filter((key) => key !== '');
};

export const rememberLanes = (extension: string, keys: readonly string[]): void => writeStored(lanesKey(extension), keys.join(','));

export type Zoom = readonly [number, number];

export const composeZoom = (current: Zoom | null, a: number, b: number): Zoom => {
  const low = Math.min(a, b);
  const high = Math.max(a, b);
  if (current === null) return [low, high];
  const span = current[1] - current[0];
  return [current[0] + low * span, current[0] + high * span];
};

export const MIN_BRUSH = 0.02;

export type ChartGrid = { readonly y: number; readonly label: string };

export type ChartTick = { readonly x: number; readonly label: string };

export type ChartMarker = { readonly x: number; readonly label: string; readonly level: number; readonly index: number };

export type ChartLane = {
  readonly key: string;
  readonly label: string;
  readonly short: string;
  readonly peak: string;
  readonly shown: boolean;
  readonly lines: readonly string[];
  readonly grid: readonly ChartGrid[];
  readonly markers: readonly ChartMarker[];
  readonly readings: readonly string[];
  readonly ticks: readonly ChartTick[];
  readonly span: string;
};

export type ChartSpan = { readonly label: string; readonly from: number; readonly to: number };

export type LanesChart = { readonly lanes: readonly ChartLane[]; readonly spans: readonly ChartSpan[] };

const LANES_CHART = 'deviceFlight.chart';

const polyline = (run: unknown): string => (Array.isArray(run) ? run.map((point) => jsonStrings(Array.isArray(point) ? point : []).join(',')).join(' ') : '');

export const parseLanesChart = (json: unknown): LanesChart | null =>
  isJson(json)
    ? {
        lanes: jsonObjects(optJSONArray(json, 'lanes')).map((it) => ({
          key: optText(it, 'key'),
          label: optText(it, 'label'),
          short: optText(it, 'short'),
          peak: optText(it, 'peak'),
          shown: optBoolean(it, 'shown'),
          lines: (optJSONArray(it, 'lines') ?? []).map(polyline),
          grid: jsonObjects(optJSONArray(it, 'grid')).map((line) => ({ y: optDouble(line, 'y', 0), label: optText(line, 'label') })),
          markers: jsonObjects(optJSONArray(it, 'markers')).map((marker) => ({ x: optDouble(marker, 'x', 0), label: optText(marker, 'label'), level: optInt(marker, 'level', DeviceLevel.Neutral), index: optInt(marker, 'index') })),
          readings: jsonStrings(optJSONArray(it, 'readings')),
          ticks: jsonObjects(optJSONArray(it, 'ticks')).map((tick) => ({ x: optDouble(tick, 'x', 0), label: optText(tick, 'label') })),
          span: optText(it, 'span'),
        })),
        spans: jsonObjects(optJSONArray(json, 'spans')).map((it) => ({ label: optText(it, 'label'), from: optDouble(it, 'from', 0), to: optDouble(it, 'to', 1) })),
      }
    : null;

export const lanesChart = async (lanes: Json, zoom: Zoom | null): Promise<LanesChart | null> => parseLanesChart(await Qgc.invokeResult(LANES_CHART, lanes, ...(zoom ?? [])));

export const sampleAt = (count: number, fraction: number): { readonly index: number; readonly x: number } | null => {
  if (count === 0) return null;
  const index = Math.max(0, Math.min(count - 1, Math.round(fraction * (count - 1))));
  return { index, x: count > 1 ? (index / (count - 1)) * 100 : 0 };
};

export type VideoRender = { readonly canStart: boolean; readonly progress: string; readonly error: string; readonly url: string; readonly expiry: string };

const VIDEO_RENDER = 'deviceFlight.render';

export const renderPath = (video: SharedPeriod): string => `view.deviceRender(${video.camera},${video.from},${video.to})`;

export const parseRender = (json: Json | null): VideoRender => ({
  canStart: optBoolean(json, 'canStart', true),
  progress: optText(json, 'progress'),
  error: optText(json, 'error'),
  url: optText(json, 'url'),
  expiry: optText(json, 'expiry'),
});

export const requestRender = (video: SharedPeriod): Promise<boolean> => Qgc.invoke(VIDEO_RENDER, video.camera, video.from, video.to);
