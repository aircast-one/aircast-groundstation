import { MODULES } from 'virtual:modules';
import { type CSSProperties, type ReactNode, Fragment, useContext, useMemo } from 'react';
import { useQgcPath } from '@/bridge/QgcState';
import type { AnalyzeTool } from '@/modules/Module';
import { useBackHandler } from '@/kotlin/Compose';
import { SnackbarHost, Surface, Text, useSnackbarHostState } from '@/m3';
import { VEHICLES_VIEW } from '@/map/VehiclePicker';
import type { DrawableName } from '@/res/drawables';
import { md } from '@/theme/Colors';
import { activeVehicleId } from '@/ui/ActiveVehicle';
import { LocalAppNavigation, navigationRefusal } from '@/ui/AppNavigation';
import { ConsoleScreen } from '@/ui/ConsoleScreen';
import { FirmwareScreen } from '@/ui/FirmwareScreen';
import { useElementSize } from '@/ui/FlyShell';
import { useHasVehicle } from '@/ui/FlyState';
import { LogDownloadScreen } from '@/ui/LogDownloadScreen';
import { DETAIL_PANE_MAX_WIDTH, LIST_DETAIL_MIN_WIDTH, LIST_PANE_WIDTH } from '@/ui/DesktopLayout';
import { EmptyState, LocalTwoPane, PageTopBar, SectionHeader, SetupRow, SetupState } from '@/ui/SetupRow';
import { MESSAGES, type VehicleMessage, VehicleMessagesPage, severitySummary, unreadCount, vehicleMessages } from '@/ui/VehicleMessages';
import { VIBRATION_VIEW, type VibrationReading, VibrationScreen, severityLabel, vibrationCaveat, vibrationGlance, vibrationReading, worstSeverity } from '@/ui/VibrationScreen';

export type AnalyzeSection = { readonly name: 'FlightData' | 'Live' | 'Vehicle'; readonly ordinal: number; readonly title: string };

export const AnalyzeSection = {
  FlightData: { name: 'FlightData', ordinal: 0, title: 'Flight data' },
  Live: { name: 'Live', ordinal: 1, title: 'Live' },
  Vehicle: { name: 'Vehicle', ordinal: 2, title: 'Vehicle' },
} as const satisfies Record<string, AnalyzeSection>;

export const AnalyzeSectionEntries: readonly AnalyzeSection[] = [AnalyzeSection.FlightData, AnalyzeSection.Live, AnalyzeSection.Vehicle];

export type AnalyzePage = {
  readonly name: string;
  readonly label: string;
  readonly description: string;
  readonly section: AnalyzeSection['name'];
  readonly icon: DrawableName;
  readonly requiresVehicle: boolean;
};

export const AnalyzePage = {
  LogDownload: { name: 'LogDownload', label: 'Flight logs', description: 'Review a flight, or download the logs on the vehicle', section: 'FlightData', icon: 'ic_download', requiresVehicle: false },
  Vibration: { name: 'Vibration', label: 'Vibration', description: 'Accelerometer vibration levels and clipping', section: 'Live', icon: 'ic_vibration', requiresVehicle: true },
  Console: { name: 'Console', label: 'Console', description: 'Vehicle shell over MAVLink', section: 'Live', icon: 'ic_terminal', requiresVehicle: true },
  Messages: { name: 'Messages', label: 'Messages', description: 'What the vehicle has said since it connected', section: 'Live', icon: 'ic_description', requiresVehicle: false },
  Firmware: { name: 'Firmware', label: 'Firmware', description: 'Flash a board through its bootloader over USB', section: 'Vehicle', icon: 'ic_developer_board', requiresVehicle: false },
} as const satisfies Record<string, AnalyzePage>;

export const AnalyzePageEntries: readonly AnalyzePage[] = [
  AnalyzePage.LogDownload,
  AnalyzePage.Vibration,
  AnalyzePage.Console,
  AnalyzePage.Messages,
  AnalyzePage.Firmware,
];

export const analyzeStatus = (page: AnalyzePage, unread: number, vibration: string | null): readonly [string, SetupState] => {
  if (page === AnalyzePage.Messages && unread > 0) return [`${unread}`, SetupState.NeedsAttention];
  if (page === AnalyzePage.Vibration && (vibration === 'danger' || vibration === 'warning')) return [severityLabel(vibration), SetupState.NeedsAttention];
  if (page === AnalyzePage.Vibration && vibration === 'normal') return [severityLabel(vibration), SetupState.Done];
  return ['', SetupState.Neutral];
};

export const analyzeSubtitle = (page: AnalyzePage, messages: readonly VehicleMessage[], vibration: VibrationReading | null = null): string => {
  if (page === AnalyzePage.Messages && messages.length > 0) return severitySummary(messages);
  if (page === AnalyzePage.Vibration) return (vibration !== null ? vibrationGlance(vibration) : null) ?? page.description;
  return page.description;
};

export const REQUIRES_VEHICLE = 'Requires a connected vehicle';

export const analyzeGate = (page: AnalyzePage, connected: boolean): string | null => (page.requiresVehicle && !connected ? REQUIRES_VEHICLE : null);

export const analyzeNote = (page: AnalyzePage, connected: boolean, vibration: string | null): string | null => {
  if (!connected) return null;
  if (page === AnalyzePage.Vibration) return vibration;
  return null;
};

const analyzeTools = (): readonly AnalyzeTool[] => MODULES.flatMap((module) => module.tools);

export const analyzePages = (): readonly AnalyzePage[] => AnalyzePageEntries.flatMap((page) => [page, ...analyzeTools().filter((tool) => tool.after === page.name)]);

const ToolRow = ({ tool, selected, onClick }: { tool: AnalyzeTool; selected: boolean; onClick: () => void }) => (
  <SetupRow title={tool.label} status="" state={SetupState.Neutral} subtitle={tool.useLiveText() ?? tool.description} onClick={onClick} icon={tool.icon} selected={selected} />
);

const AnalyzePageList = ({ onSelect, className, style, selected = null }: { onSelect: (page: AnalyzePage) => void; className?: string; style?: CSSProperties; selected?: AnalyzePage | null }) => {
  const vibrationJson = useQgcPath(VIBRATION_VIEW);
  const connected = useHasVehicle();
  const caveat = useMemo(() => vibrationCaveat(vibrationJson), [vibrationJson]);
  const messagesJson = useQgcPath(MESSAGES);
  const vibration = useMemo(() => vibrationReading(vibrationJson), [vibrationJson]);
  const vibrationLevel = vibration !== null ? worstSeverity(vibration) : null;
  const unread = useMemo(() => unreadCount(messagesJson), [messagesJson]);
  const messages = useMemo(() => vehicleMessages(messagesJson), [messagesJson]);

  return (
    <div className={`flex flex-col overflow-y-auto ${className ?? ''}`} style={style}>
      <div className="flex w-full flex-col px-4 pt-5 pb-2">
        <Text typography="headlineMedium">Analyze</Text>
        <Text typography="bodyMedium" color={md('onSurfaceVariant')}>
          Logs and tools for the connected vehicle
        </Text>
      </div>
      {AnalyzeSectionEntries.map((section) => (
        <Fragment key={section.name}>
          <SectionHeader text={section.title} />
          {analyzePages().filter((page) => page.section === section.name).map((page) => {
            const tool = analyzeTools().find((it) => it === page);
            if (tool !== undefined) return <ToolRow key={page.name} tool={tool} selected={page === selected} onClick={() => onSelect(page)} />;
            const [status, state] = analyzeStatus(page, unread, vibrationLevel);
            return (
              <SetupRow
                key={page.name}
                title={page.label}
                status={status}
                state={state}
                subtitle={[analyzeSubtitle(page, messages, vibration), analyzeNote(page, connected, caveat)].filter((it) => it !== null).join('\n')}
                onClick={() => onSelect(page)}
                icon={page.icon}
                selected={page === selected}
              />
            );
          })}
        </Fragment>
      ))}
    </div>
  );
};

export const AnalyzeScreen = ({ page, onSelect, className }: { page: AnalyzePage | null; onSelect: (page: AnalyzePage | null) => void; className?: string }) => {
  const navigation = useContext(LocalAppNavigation);
  const outerTwoPane = useContext(LocalTwoPane);
  const toasts = useSnackbarHostState();
  const { ref, size } = useElementSize();
  const switchTo = (next: AnalyzePage | null) => {
    const refused = page !== null ? navigationRefusal(navigation.blockedReason.value, true) : null;
    if (refused !== null) void toasts.showSnackbar(refused);
    else onSelect(next);
  };
  const leave = () => switchTo(null);
  useBackHandler(page !== null, leave);

  const wide = size.width >= LIST_DETAIL_MIN_WIDTH;
  return (
    <div ref={ref} className={`relative size-full ${className ?? ''}`}>
      <div className="flex size-full">
        {wide ? <AnalyzePageList onSelect={switchTo} className="h-full shrink-0 bg-surface-container-low" style={{ width: LIST_PANE_WIDTH }} selected={page} /> : null}
        {page === null ? (
          wide ? (
            <Surface className="h-full min-w-0 flex-1">
              <EmptyState icon="ic_analytics" title="Analyze" text="Choose a tool on the left." />
            </Surface>
          ) : (
            <Surface className="flex size-full flex-col">
              <AnalyzePageList onSelect={onSelect} className="size-full" />
            </Surface>
          )
        ) : (
          <div className={wide ? 'h-full min-w-0 flex-1 bg-surface' : 'size-full'}>
            <LocalTwoPane.Provider value={wide || outerTwoPane}>
              <AnalyzePageBody key={page.name} page={page} leave={leave} style={wide ? { maxWidth: DETAIL_PANE_MAX_WIDTH } : undefined} />
            </LocalTwoPane.Provider>
          </div>
        )}
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-4 flex justify-center">
        <SnackbarHost hostState={toasts} />
      </div>
    </div>
  );
};

const PAGE_BODIES: Readonly<Record<keyof typeof AnalyzePage, () => ReactNode>> = {
  LogDownload: () => <LogDownloadScreen />,
  Console: () => <ConsoleScreen />,
  Vibration: () => <VibrationScreen />,
  Firmware: () => <FirmwareScreen />,
  Messages: () => <VehicleMessagesPage />,
};

const pageBody = (page: AnalyzePage): ReactNode => {
  const tool = analyzeTools().find((it) => it === page);
  return tool !== undefined ? <tool.Screen /> : PAGE_BODIES[page.name as keyof typeof AnalyzePage]();
};

const AnalyzePageBody = ({ page, leave, style }: { page: AnalyzePage; leave: () => void; style?: CSSProperties }) => {
  const gate = analyzeGate(page, useHasVehicle());
  const vehiclesJson = useQgcPath(VEHICLES_VIEW);
  const reloadKey = useMemo(() => (page.requiresVehicle || page === AnalyzePage.LogDownload ? activeVehicleId(vehiclesJson) : null), [vehiclesJson, page]);
  return (
    <div className="flex size-full flex-col" style={gate === null ? style : undefined}>
      <PageTopBar title={page.label} backLabel="Back to Analyze" onBack={leave} />
      <Surface className="flex min-h-0 w-full flex-1 flex-col">
        {gate !== null ? <EmptyState icon={page.icon} title={gate} text="" className="flex-1 justify-center" /> : <Fragment key={String(reloadKey)}>{pageBody(page)}</Fragment>}
      </Surface>
    </div>
  );
};
