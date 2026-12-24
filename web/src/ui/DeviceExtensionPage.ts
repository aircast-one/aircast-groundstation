import { type Json, isJson, jsonObjects, jsonStrings, optBoolean, optInt, optJSONArray, optJSONObject, optText } from '@/bridge/Json';
import { type DeviceBadge, type DeviceChartView, type DeviceOption, parseOptions } from '@/ui/DeviceKit';
import { DeviceLevel } from '@/ui/DeviceLevel';
import type { DeviceMethod } from '@/ui/DeviceView';

export type PageField = {
  readonly name: string;
  readonly label: string;
  readonly type: string;
  readonly value: string;
  readonly placeholder: string;
  readonly hint: string;
  readonly options: readonly DeviceOption[];
  readonly accept: string;
  readonly required: boolean;
};

export type PageForm = {
  readonly label: string;
  readonly method: DeviceMethod;
  readonly path: string;
  readonly success: string;
  readonly confirm: string;
  readonly danger: boolean;
  readonly values: Readonly<Record<string, string>>;
  readonly fields: readonly PageField[];
  readonly note: string;
};

export type PageItem = { readonly title: string; readonly when: string; readonly lines: readonly string[]; readonly badges: readonly DeviceBadge[]; readonly actions: readonly PageForm[] };

export type PageToggle = { readonly label: string; readonly on: boolean; readonly start: PageForm; readonly stop: PageForm };

export type PageMoment = { readonly index: number; readonly at: string; readonly text: string; readonly level: number; readonly note: string; readonly badge: string; readonly minor: boolean };

export type PageVideo = { readonly camera: string; readonly url: string; readonly size: string; readonly from: string; readonly to: string; readonly share: boolean };

export type TimelinePart = { readonly title: string; readonly span: string; readonly videos: readonly PageVideo[]; readonly moments: readonly PageMoment[] };

export type PageLink = { readonly label: string; readonly path: string; readonly copy: string };

export type PageBlock =
  | { readonly type: 'text'; readonly text: string }
  | { readonly type: 'alert'; readonly notice: DeviceBadge }
  | { readonly type: 'row'; readonly title: string; readonly text: string; readonly badge: DeviceBadge | null; readonly signal: number | null }
  | { readonly type: 'details'; readonly details: readonly { readonly label: string; readonly value: string }[] }
  | { readonly type: 'chart'; readonly chart: DeviceChartView }
  | { readonly type: 'list'; readonly text: string; readonly items: readonly PageItem[] }
  | { readonly type: 'form'; readonly form: PageForm }
  | { readonly type: 'address'; readonly path: string }
  | { readonly type: 'timeline'; readonly parts: readonly TimelinePart[] }
  | { readonly type: 'lanes'; readonly lanes: Json }
  | { readonly type: 'links'; readonly links: readonly PageLink[] }
  | FoldedBlock;

export type FoldedBlock = {
  readonly type: 'folded';
  readonly key: string;
  readonly title: string;
  readonly text: string;
  readonly badge: DeviceBadge | null;
  readonly open: boolean;
  readonly toggle: PageToggle | null;
  readonly blocks: readonly PageBlock[];
};

export type PageSection = { readonly title: string; readonly blocks: readonly PageBlock[] };

export type ExtensionPage = { readonly status: DeviceBadge; readonly sections: readonly PageSection[] };

export type ExtensionPageView = { readonly id: string; readonly name: string; readonly installed: boolean; readonly running: boolean; readonly settings: string; readonly page: ExtensionPage | null };

export type CameraExtension = { readonly id: string; readonly name: string; readonly href: string; readonly running: boolean; readonly blocks: readonly FoldedBlock[] };

const TONE_LEVELS: ReadonlyMap<string, number> = new Map([
  ['ok', DeviceLevel.Ready],
  ['attention', DeviceLevel.Warn],
  ['problem', DeviceLevel.Blocked],
]);

const toneLevel = (json: Json): number => TONE_LEVELS.get(optText(json, 'tone')) ?? DeviceLevel.Neutral;

const toneBadge = (json: Json): DeviceBadge => ({ level: toneLevel(json), text: optText(json, 'text') });

const optToneBadge = (json: Json): DeviceBadge | null => {
  const badge = optJSONObject(json, 'badge');
  return badge === null ? null : toneBadge(badge);
};

const parseField = (json: Json): PageField => ({
  name: optText(json, 'name'),
  label: optText(json, 'label'),
  type: optText(json, 'type'),
  value: optText(json, 'value'),
  placeholder: optText(json, 'placeholder'),
  hint: optText(json, 'hint'),
  options: parseOptions(json, 'options'),
  accept: optText(json, 'accept'),
  required: optBoolean(json, 'required'),
});

const METHODS: ReadonlyMap<string, DeviceMethod> = new Map<string, DeviceMethod>([
  ['POST', 'POST'],
  ['PUT', 'PUT'],
  ['DELETE', 'DELETE'],
]);

const parseForm = (json: Json | null): PageForm | null => {
  const method = METHODS.get(optText(json, 'method'));
  const values = optJSONObject(json, 'values');
  return json === null || method === undefined
    ? null
    : {
        label: optText(json, 'label'),
        method,
        path: optText(json, 'path'),
        success: optText(json, 'success'),
        confirm: optText(json, 'confirm'),
        danger: optBoolean(json, 'danger'),
        values: Object.fromEntries(Object.keys(values ?? {}).map((name) => [name, optText(values, name)])),
        fields: jsonObjects(optJSONArray(json, 'fields')).map(parseField),
        note: optText(json, 'note'),
      };
};

const parseItem = (json: Json): PageItem => ({
  title: optText(json, 'title'),
  when: optText(json, 'when'),
  lines: jsonStrings(optJSONArray(json, 'lines')),
  badges: jsonObjects(optJSONArray(json, 'badges')).map(toneBadge),
  actions: jsonObjects(optJSONArray(json, 'actions')).flatMap((action) => parseForm(action) ?? []),
});

const parseToggle = (json: Json | null): PageToggle | null => {
  const start = parseForm(optJSONObject(json, 'start'));
  const stop = parseForm(optJSONObject(json, 'stop'));
  return start === null || stop === null ? null : { label: optText(json, 'label'), on: optBoolean(json, 'on'), start, stop };
};

const lastReading = (values: readonly number[], unit: string): string => {
  const last = values.at(-1) ?? -1;
  return last < 0 ? 'no reading' : unit === 'percent' ? `${Math.round(last)}%` : `${Math.round(last)} ${unit}`.trim();
};

const parsePageChart = (json: Json): readonly PageBlock[] => {
  const chart = optJSONObject(json, 'chart');
  const values = (optJSONArray(chart, 'values') ?? []).filter((value): value is number => typeof value === 'number');
  const badge = optToneBadge(json);
  const said = optText(json, 'text') || lastReading(values, optText(chart, 'unit'));
  return values.length < 2
    ? []
    : [{ type: 'chart', chart: { label: optText(json, 'title'), values, max: optInt(chart, 'max', 100), value: badge === null ? said : `${said} · ${badge.text}`, level: badge?.level ?? DeviceLevel.Neutral } }];
};

const parseVideo = (json: Json): PageVideo => ({ camera: optText(json, 'camera'), url: optText(json, 'url'), size: optText(json, 'size'), from: optText(json, 'from'), to: optText(json, 'to'), share: optBoolean(json, 'share') });

const parseTimeline = (json: Json): readonly TimelinePart[] => {
  const parts = jsonObjects(optJSONArray(json, 'timeline')).map((part) => ({ part, moments: jsonObjects(optJSONArray(part, 'moments')) }));
  return parts.map(({ part, moments }, at) => {
    const before = parts.slice(0, at).reduce((count, earlier) => count + earlier.moments.length, 0);
    return {
      title: optText(part, 'title'),
      span: optText(part, 'span'),
      videos: jsonObjects(optJSONArray(part, 'videos')).map(parseVideo),
      moments: moments.map((moment, index) => ({
        index: before + index,
        at: optText(moment, 'at'),
        text: optText(moment, 'text'),
        level: toneLevel(moment),
        note: optText(moment, 'note'),
        badge: optText(moment, 'badge'),
        minor: optBoolean(moment, 'minor'),
      })),
    };
  });
};

const parseFolded = (json: Json): FoldedBlock => ({
  type: 'folded',
  key: optText(json, 'key'),
  title: optText(json, 'title'),
  text: optText(json, 'text'),
  badge: optToneBadge(json),
  open: optBoolean(json, 'open'),
  toggle: parseToggle(optJSONObject(json, 'toggle')),
  blocks: parseBlocks(json),
});

const parseBlock = (json: Json): readonly PageBlock[] => {
  const type = optText(json, 'type');
  const text = optText(json, 'text');
  switch (type) {
    case 'text':
      return [{ type, text }];
    case 'alert':
      return [{ type, notice: toneBadge(json) }];
    case 'row':
      return [{ type, title: optText(json, 'title'), text, badge: optToneBadge(json), signal: typeof json.signal === 'number' ? Math.min(100, Math.max(0, json.signal)) : null }];
    case 'details':
      return [{ type, details: jsonObjects(optJSONArray(json, 'details')).map((detail) => ({ label: optText(detail, 'label'), value: optText(detail, 'value') })) }];
    case 'chart':
      return parsePageChart(json);
    case 'list':
      return [{ type, text, items: jsonObjects(optJSONArray(json, 'items')).map(parseItem) }];
    case 'form': {
      const form = parseForm(optJSONObject(json, 'form'));
      return form === null ? [] : [{ type, form }];
    }
    case 'address':
      return [{ type, path: optText(json, 'path') }];
    case 'timeline':
      return [{ type, parts: parseTimeline(json) }];
    case 'lanes': {
      const lanes = optJSONObject(json, 'lanes');
      return lanes === null || jsonObjects(optJSONArray(lanes, 'lanes')).length === 0 ? [] : [{ type, lanes }];
    }
    case 'links':
      return [{ type, links: jsonObjects(optJSONArray(json, 'links')).map((link) => ({ label: optText(link, 'label'), path: optText(link, 'path'), copy: optText(link, 'copy') })) }];
    case 'folded':
      return [parseFolded(json)];
    default:
      return [];
  }
};

const parseBlocks = (json: Json): readonly PageBlock[] => jsonObjects(optJSONArray(json, 'blocks')).flatMap(parseBlock);

const parsePage = (json: Json | null): ExtensionPage | null =>
  json === null
    ? null
    : {
        status: toneBadge(optJSONObject(json, 'status') ?? {}),
        sections: jsonObjects(optJSONArray(json, 'sections')).map((section) => ({ title: optText(section, 'title'), blocks: parseBlocks(section) })),
      };

export const parseExtensionPage = (json: unknown): ExtensionPageView | null =>
  isJson(json)
    ? { id: optText(json, 'id'), name: optText(json, 'name'), installed: optBoolean(json, 'installed'), running: optBoolean(json, 'running'), settings: optText(json, 'settings'), page: parsePage(optJSONObject(json, 'page')) }
    : null;

export const parseCameraExtensions = (json: Json | null): readonly CameraExtension[] =>
  jsonObjects(optJSONArray(json, 'extensions')).map((extension) => ({
    id: optText(extension, 'id'),
    name: optText(extension, 'name'),
    href: optText(extension, 'href'),
    running: optBoolean(extension, 'running'),
    blocks: parseBlocks(extension).filter((block): block is FoldedBlock => block.type === 'folded'),
  }));

export const cameraAnchor = (id: string, key: string): string => (key === '' ? `cam-ext-${id}` : `cam-ext-${id}-${key}`);

export const entryAnchor = (key: string): string => `entry-${key}`;

export const entryLink = (base: string, path: string, key: string): string => `${base}#device=${encodeURIComponent(`${path}#${entryAnchor(key)}`)}`;

export const hasMoments = (parts: readonly TimelinePart[]): boolean => parts.some((part) => part.moments.length > 0);

export const opensOnAlerts = (parts: readonly TimelinePart[]): boolean => parts.some((part) => part.moments.some((moment) => !moment.minor));

export const isEntry = (block: PageBlock): block is FoldedBlock => block.type === 'folded' && block.key !== '';

export type FormFiles = Readonly<Record<string, File | null>>;

export const formParts = (form: PageForm, values: Readonly<Record<string, string>>): Readonly<Record<string, string>> => ({
  ...form.values,
  ...Object.fromEntries(form.fields.filter((field) => field.type !== 'file' && (field.type !== 'checkbox' || (values[field.name] ?? '') !== '')).map((field) => [field.name, field.type === 'checkbox' ? '1' : values[field.name] ?? ''])),
});

export const missingField = (form: PageForm, values: Readonly<Record<string, string>>, files: FormFiles): PageField | undefined =>
  form.fields.find((field) => field.required && (field.type === 'file' ? (files[field.name] ?? null) === null : (values[field.name] ?? '').trim() === ''));

export const uploads = (form: PageForm): boolean => form.fields.some((field) => field.type === 'file');

export const shareText = (video: PageVideo): string =>
  `Send about ${video.size} of ${video.camera} video to Aircast cloud to burn the telemetry in? It goes over this device's internet connection — on cellular it counts against the data plan.`;
