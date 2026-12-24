import { type PointerEvent, useLayoutEffect, useRef, useState } from 'react';
import type { Json } from '@/bridge/Json';
import { useQgcPath } from '@/bridge/QgcState';
import { useProduceState } from '@/kotlin/Compose';
import { mutableStateOf, useValue } from '@/kotlin/State';
import { FilterChip, OutlinedButton, Text, TextButton } from '@/m3';
import { MaterialIcon } from '@/res/Icon';
import { aircast, md } from '@/theme/Colors';
import { type PageMoment, type PageVideo, type TimelinePart, hasMoments, opensOnAlerts, shareText } from '@/ui/DeviceExtensionPage';
import { ConfirmDialog, LinkButton, QrImage, levelColor, useCopy } from '@/ui/DeviceKit';
import { type ChartLane, type LanesChart, MIN_BRUSH, type Zoom, composeZoom, laneKeys, lanesChart, parseRender, rememberLanes, renderPath, requestRender, sampleAt, storedLanes, toggled } from '@/ui/DeviceLanes';
import { DeviceLevel } from '@/ui/DeviceLevel';
import { deviceUrl } from '@/ui/DeviceView';

const laneChoice = mutableStateOf<Readonly<Record<string, readonly string[]>>>({});

const muted = md('onSurfaceVariant');

type Pointing = { readonly active: number | null; readonly onActive: (index: number | null) => void };

export const Timeline = ({ parts, active, onActive }: Pointing & { parts: readonly TimelinePart[] }) => {
  const [alertsOnly, setAlertsOnly] = useState(opensOnAlerts(parts));
  const body = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => void Array.from(body.current?.querySelectorAll('li') ?? []).at(-1)?.scrollIntoView({ block: 'end' }), []);
  if (!hasMoments(parts)) return null;
  return (
    <div ref={body}>
      <div role="group" aria-label="Lines" className="flex flex-wrap items-center gap-2 px-list py-2">
        <FilterChip selected={alertsOnly} onClick={() => setAlertsOnly(true)} label="Alerts only" />
        <FilterChip selected={!alertsOnly} onClick={() => setAlertsOnly(false)} label="Everything" />
      </div>
      {parts.map((part, index) => (
        <PartRows key={`${index}-${part.title}`} part={part} alertsOnly={alertsOnly} active={active} onActive={onActive} />
      ))}
    </div>
  );
};

const PartRows = ({ part, alertsOnly, active, onActive }: Pointing & { part: TimelinePart; alertsOnly: boolean }) => (
  <div role="group" aria-label={part.title === '' ? 'Lines' : part.title} className="px-list">
    {part.title !== '' ? (
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 pt-4 pb-1">
        <Text typography="labelMedium" color={muted} className="tracking-wide uppercase">
          {part.title}
        </Text>
        {part.span !== '' ? (
          <Text typography="labelSmall" monospace color={muted}>
            {part.span}
          </Text>
        ) : null}
      </div>
    ) : null}
    {part.videos.length > 0 ? (
      <div className="flex flex-wrap items-center gap-2 py-1">
        {part.videos.map((video) => (
          <VideoLinks key={video.camera} video={video} />
        ))}
      </div>
    ) : null}
    <ol className="flex flex-col">
      {part.moments
        .filter((moment) => !alertsOnly || !moment.minor)
        .map((moment) => (
          <MomentRow key={moment.index} moment={moment} active={active === moment.index} onActive={onActive} />
        ))}
    </ol>
  </div>
);

const MomentRow = ({ moment, active, onActive }: { moment: PageMoment; active: boolean; onActive: (index: number | null) => void }) => (
  <li
    className={`-mx-2 flex flex-wrap items-baseline gap-x-3 gap-y-0.5 rounded-shape-xs px-2 py-1 ${active ? 'bg-surface-container-highest' : ''}`}
    onPointerEnter={() => onActive(moment.index)}
    onPointerLeave={() => onActive(null)}
    onClick={() => onActive(moment.index)}
  >
    <Text typography="bodySmall" monospace color={muted} className="w-16 shrink-0">
      {moment.at}
    </Text>
    <Text typography="bodyMedium" color={moment.level === DeviceLevel.Neutral ? md('onSurface') : levelColor(moment.level)} className="min-w-0 flex-1">
      {moment.text}
    </Text>
    {moment.note !== '' ? (
      <Text typography="labelSmall" monospace color={muted}>
        {moment.note}
      </Text>
    ) : null}
    {moment.badge !== '' ? (
      <span className="rounded-full border border-outline-variant px-2 py-0.5">
        <Text typography="labelSmall" color={muted}>
          {moment.badge}
        </Text>
      </span>
    ) : null}
  </li>
);

const VideoLinks = ({ video }: { video: PageVideo }) => (
  <>
    <LinkButton href={deviceUrl(video.url)} look="outlined" download title="The telemetry is a subtitle track in this video — turn subtitles on in your player to see it">
      <MaterialIcon name="download" size={18} />
      Video · {video.camera}
    </LinkButton>
    {video.share ? <VideoShare video={video} /> : null}
  </>
);

const VideoShare = ({ video }: { video: PageVideo }) => {
  const label = `Share version · ${video.camera}`;
  const copy = useCopy();
  const render = parseRender(useQgcPath(renderPath(video)));
  const [asking, setAsking] = useState(false);
  return (
    <div className="flex flex-wrap items-center gap-2">
      {render.canStart ? (
        <OutlinedButton title="Burns the telemetry into the picture in Aircast cloud, so it survives Telegram, WhatsApp and any player" onClick={() => setAsking(true)}>
          {label}
        </OutlinedButton>
      ) : null}
      {render.progress !== '' ? (
        <Text typography="bodySmall" color={muted}>
          {render.progress}
        </Text>
      ) : null}
      {render.error !== '' ? (
        <div role="alert">
          <Text typography="bodySmall" color={md('error')}>
            {render.error}
          </Text>
        </div>
      ) : null}
      {render.url !== '' ? (
        <div role="group" aria-label="Share version" className="flex basis-full flex-wrap items-center gap-3">
          <QrImage text={render.url} alt="QR code for the share link" className="size-24 rounded-shape-xs bg-white p-1" />
          <div className="flex flex-col items-start gap-1">
            <a href={render.url} target="_blank" rel="noopener noreferrer" className="text-label-large text-primary underline">
              Open the share version
            </a>
            <TextButton onClick={() => copy(render.url)}>Copy link</TextButton>
            <Text typography="labelSmall" color={muted}>
              {render.expiry}
            </Text>
          </div>
        </div>
      ) : null}
      {asking ? <ConfirmDialog title={label} text={shareText(video)} confirm="Send" onConfirm={() => void requestRender(video)} onDismiss={() => setAsking(false)} /> : null}
    </div>
  );
};

type Brush = { readonly from: number; readonly to: number };

type Plot = {
  readonly cursor: number | null;
  readonly brush: Brush | null;
  readonly active: number | null;
  readonly down: (event: PointerEvent<HTMLElement>) => void;
  readonly move: (event: PointerEvent<HTMLElement>) => void;
  readonly up: (event: PointerEvent<HTMLElement>) => void;
  readonly leave: (event: PointerEvent<HTMLElement>) => void;
};

const fractionIn = (event: PointerEvent<HTMLElement>): number => {
  const box = event.currentTarget.getBoundingClientRect();
  return box.width > 0 ? Math.max(0, Math.min(1, (event.clientX - box.left) / box.width)) : 0;
};

export const Lanes = ({ extension, lanes, active }: { extension: string; lanes: Json; active: number | null }) => {
  const chosen = useValue(laneChoice)[extension];
  const [zoom, setZoom] = useState<Zoom | null>(null);
  const [cursor, setCursor] = useState<number | null>(null);
  const [brush, setBrush] = useState<Brush | null>(null);
  const chart = useProduceState<LanesChart | null>(null, [lanes, zoom], async (set) => set(await lanesChart(lanes, zoom)));
  if (chart === null) return null;
  const keys = laneKeys(
    chosen ?? storedLanes(extension),
    chart.lanes.filter((lane) => lane.shown).map((lane) => lane.key),
  );
  const toggle = (key: string) => {
    const next = toggled(keys, key);
    rememberLanes(extension, next);
    laneChoice.value = { ...laneChoice.value, [extension]: next };
  };
  const plot: Plot = {
    cursor,
    brush,
    active,
    down: (event) => {
      if (event.button > 0) return;
      const at = fractionIn(event);
      event.currentTarget.setPointerCapture(event.pointerId);
      event.preventDefault();
      setBrush({ from: at, to: at });
      setCursor(at);
    },
    move: (event) => (brush !== null ? setBrush({ ...brush, to: fractionIn(event) }) : setCursor(fractionIn(event))),
    up: (event) => {
      if (brush === null) return;
      const at = fractionIn(event);
      setBrush(null);
      if (Math.abs(at - brush.from) >= MIN_BRUSH) setZoom(composeZoom(zoom, brush.from, at));
    },
    leave: (event) => (event.pointerType === 'mouse' && brush === null ? setCursor(null) : undefined),
  };
  const shown = chart.lanes.filter((lane) => keys.includes(lane.key));
  return (
    <div className="mt-2 border-t border-outline-variant pt-3">
      <div role="group" aria-label="Lanes" className="flex flex-wrap items-center gap-2 px-list">
        {chart.lanes.map((lane) => (
          <FilterChip
            key={lane.key}
            selected={keys.includes(lane.key)}
            onClick={() => toggle(lane.key)}
            label={
              <span title={lane.label} className="flex items-baseline gap-1.5">
                {lane.short !== '' ? lane.short : lane.label}
                {lane.peak !== '' ? (
                  <Text typography="labelSmall" monospace color={aircast('warning')}>
                    {lane.peak}
                  </Text>
                ) : null}
              </span>
            }
          />
        ))}
      </div>
      {chart.spans.length > 0 || zoom !== null ? (
        <div role="group" aria-label="Zoom" className="flex flex-wrap items-center gap-2 px-list pt-2">
          {chart.spans.map((span) => (
            <FilterChip key={span.label} selected={zoom !== null && zoom[0] === span.from && zoom[1] === span.to} onClick={() => setZoom([span.from, span.to])} label={span.label} />
          ))}
          {zoom !== null ? <TextButton onClick={() => setZoom(null)}>Show all</TextButton> : null}
        </div>
      ) : null}
      {shown.map((lane, index) => (
        <LaneChart key={lane.key} lane={lane} plot={plot} last={index === shown.length - 1} />
      ))}
      <div className="px-list pt-3">
        <Text typography="bodySmall" color={muted}>
          Point at a lane to read every lane at that moment. Drag across one to zoom them all. Dashed lines are the moments listed above.
        </Text>
      </div>
    </div>
  );
};

const markerColor = (level: number): string => (level === DeviceLevel.Neutral ? muted : levelColor(level));

const percent = (fraction: number): string => `${(fraction * 100).toFixed(1)}%`;

const readoutAlign = (x: number): string => (x < 15 ? '' : x > 85 ? '-translate-x-full' : '-translate-x-1/2');

const LaneChart = ({ lane, plot, last }: { lane: ChartLane; plot: Plot; last: boolean }) => {
  const sample = plot.cursor === null ? null : sampleAt(lane.readings.length, plot.cursor);
  return (
    <div role="group" aria-label={lane.label} className="px-list pt-4">
      <Text typography="labelSmall" color={muted} className="tracking-wide uppercase">
        {lane.label}
      </Text>
      <div className="relative mt-1 h-28 touch-none select-none" onPointerDown={plot.down} onPointerMove={plot.move} onPointerUp={plot.up} onPointerLeave={plot.leave}>
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full" role="img" aria-label={`${lane.label} over time`}>
          {lane.grid.map((line) => (
            <line key={line.y} x1="0" x2="100" y1={line.y} y2={line.y} stroke={md('onSurface')} strokeOpacity={0.12} strokeWidth="1" vectorEffect="non-scaling-stroke" />
          ))}
          {lane.markers.map((marker) => (
            <line
              key={marker.index}
              x1={marker.x}
              x2={marker.x}
              y1="0"
              y2="100"
              stroke={markerColor(marker.level)}
              strokeWidth="1"
              vectorEffect="non-scaling-stroke"
              strokeDasharray={marker.index === plot.active ? undefined : '2 2'}
              strokeOpacity={marker.index === plot.active ? 1 : 0.7}
              aria-current={marker.index === plot.active ? 'true' : undefined}
              className={marker.level === DeviceLevel.Neutral && marker.index !== plot.active ? 'max-sm:hidden' : ''}
            >
              <title>{marker.label}</title>
            </line>
          ))}
          {lane.lines.map((points) => (
            <polyline key={points} points={points} fill="none" stroke={md('primary')} strokeWidth="1.5" vectorEffect="non-scaling-stroke" />
          ))}
        </svg>
        <div aria-label={`${lane.label} scale`} className="pointer-events-none absolute inset-y-0 right-0">
          {lane.grid.map((line) => (
            <span key={line.y} className="absolute right-0 -translate-y-1/2 rounded-shape-xs bg-surface/80 px-1 whitespace-nowrap" style={{ top: `${line.y}%` }}>
              <Text typography="labelSmall" monospace color={muted}>
                {line.label}
              </Text>
            </span>
          ))}
        </div>
        {plot.brush !== null ? (
          <div className="pointer-events-none absolute inset-y-0 bg-primary/15" style={{ left: percent(Math.min(plot.brush.from, plot.brush.to)), width: percent(Math.abs(plot.brush.to - plot.brush.from)) }} />
        ) : null}
        {sample !== null ? (
          <>
            <div className="pointer-events-none absolute inset-y-0 w-px bg-on-surface/40" style={{ left: `${sample.x}%` }} />
            <div
              role="tooltip"
              className={`pointer-events-none absolute top-0 z-10 rounded-shape-xs border border-outline-variant bg-surface-container-highest px-2 py-1 whitespace-nowrap shadow-sm ${readoutAlign(sample.x)}`}
              style={{ left: `${sample.x}%` }}
            >
              <Text typography="labelSmall" monospace>
                {lane.readings[sample.index]}
              </Text>
            </div>
          </>
        ) : null}
      </div>
      {last ? (
        <>
          <div className="relative h-5" aria-label="Time">
            {lane.ticks.map((tick, index, all) => (
              <span key={tick.x} className={`absolute top-0.5 ${index === 0 ? '' : index === all.length - 1 ? '-translate-x-full' : '-translate-x-1/2'}`} style={{ left: `${tick.x}%` }}>
                <Text typography="labelSmall" monospace color={muted}>
                  {tick.label}
                </Text>
              </span>
            ))}
          </div>
          <Text typography="labelSmall" color={muted}>
            {lane.span}
          </Text>
        </>
      ) : null}
    </div>
  );
};
