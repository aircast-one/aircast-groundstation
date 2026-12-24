import { type ReactNode, useContext, useEffect, useRef, useState } from 'react';
import { copyToClipboard } from '@/kotlin/Platform';
import { useValue } from '@/kotlin/State';
import { deviceServed } from '@/app/DeviceLink';
import { Checkbox, FilledTonalButton, OutlinedTextField, Text, TextButton } from '@/m3';
import { MaterialIcon } from '@/res/Icon';
import { md } from '@/theme/Colors';
import { useDesktopLayout } from '@/ui/DesktopLayout';
import { PartDisclosure } from '@/ui/DeviceKitCamera';
import {
  type CameraExtension,
  type ExtensionPage,
  type ExtensionPageView,
  type FoldedBlock,
  type FormFiles,
  type PageBlock,
  type PageField,
  type PageForm,
  type PageItem,
  type PageLink,
  type PageSection,
  type PageToggle,
  cameraAnchor,
  entryAnchor,
  entryLink,
  formParts,
  isEntry,
  missingField,
  parseExtensionPage,
  uploads,
} from '@/ui/DeviceExtensionPage';
import {
  ActionButton,
  ConfirmDialog,
  CopyRow,
  DeviceBadgeText,
  DeviceChart,
  DeviceColumns,
  DeviceFact,
  DeviceNotice,
  type DeviceRequest,
  DeviceSection,
  DeviceSelect,
  DeviceSwitchRow,
  DeviceText,
  DeviceWaiting,
  LinkButton,
  SecretField,
  levelColor,
  useFormDraft,
} from '@/ui/DeviceKit';
import { DeviceLevel } from '@/ui/DeviceLevel';
import type { DeviceScreenProps } from '@/ui/DeviceScreens';
import { type DeviceExtension, extensionPage, parseExtensionList } from '@/ui/DeviceStatus';
import { Lanes, Timeline } from '@/ui/DeviceTimeline';
import { type DeviceRefusal, deviceSend, deviceUpload, deviceUrl, useDeviceReading, useDeviceView } from '@/ui/DeviceView';
import { openedSection } from '@/ui/DeviceCameras';
import { LocalChangeNotice } from '@/ui/ValueRow';

type Place = { readonly extension: string; readonly path: string; readonly opened: string };

const muted = md('onSurfaceVariant');

const formRequest = (form: PageForm): DeviceRequest => ({ method: form.method, path: form.path, ...(Object.keys(form.values).length > 0 ? { body: form.values } : {}) });

const formConfirm = (form: PageForm) => (form.confirm === '' ? null : { title: form.label, text: form.confirm, confirm: form.label });

const FILE_INPUT =
  'block w-full max-w-md cursor-pointer rounded-shape-xs border border-outline text-body-small text-on-surface-variant file:mr-3 file:cursor-pointer file:border-0 file:bg-secondary-container file:px-3 file:py-2 file:text-label-large file:text-on-secondary-container';

const FieldInput = ({ field, value, refusal, onValue, onFile }: { field: PageField; value: string; refusal: DeviceRefusal | null; onValue: (value: string) => void; onFile: (file: File | null) => void }) => {
  const refused = refusal?.field === field.name;
  const said = refused ? refusal.message : field.hint !== '' ? field.hint : undefined;
  if (field.type === 'checkbox')
    return (
      <span className="flex items-center gap-3">
        <Checkbox checked={value !== ''} label={field.label} onCheckedChange={(on) => onValue(on ? '1' : '')} />
        <Text typography="bodyMedium">{field.label}</Text>
      </span>
    );
  if (field.type === 'select') return <DeviceSelect label={field.label} value={value} options={field.options} onPick={onValue} />;
  if (field.type === 'file')
    return (
      <label className="grid gap-label">
        <Text typography="bodyMedium">{field.label}</Text>
        <input type="file" accept={field.accept} aria-label={field.label} className={FILE_INPUT} onChange={(event) => onFile(event.target.files?.[0] ?? null)} />
        {said !== undefined ? (
          <Text typography="bodyMedium" color={refused ? md('error') : muted}>
            {said}
          </Text>
        ) : null}
      </label>
    );
  if (field.type === 'password') return <SecretField label={field.label} value={value} placeholder={field.placeholder} isError={refused} supportingText={said} onValueChange={onValue} />;
  return (
    <OutlinedTextField
      label={field.label}
      ariaLabel={field.label}
      value={value}
      placeholder={field.placeholder}
      keyboardType={field.type === 'number' ? 'number' : 'text'}
      autoCorrect={false}
      isError={refused}
      supportingText={said}
      onValueChange={onValue}
    />
  );
};

const FieldsForm = ({ form }: { form: PageForm }) => {
  const [round, setRound] = useState(0);
  return <FieldsRound key={round} form={form} onUploaded={() => setRound(round + 1)} />;
};

const FieldsRound = ({ form, onUploaded }: { form: PageForm; onUploaded: () => void }) => {
  const notice = useContext(LocalChangeNotice);
  const { values, set, saved } = useFormDraft(form.fields, form.method);
  const [files, setFiles] = useState<FormFiles>({});
  const [busy, setBusy] = useState(false);
  const [asking, setAsking] = useState(false);
  const [refusal, setRefusal] = useState<DeviceRefusal | null>(null);
  const sending = uploads(form);
  const send = async () => {
    const parts = formParts(form, values);
    setBusy(true);
    setRefusal(null);
    const answer = sending
      ? await deviceUpload(form.method, form.path, [
          ...Object.entries(files).flatMap(([name, file]) => (file === null ? [] : [{ name, file }])),
          ...Object.entries(parts).flatMap(([name, value]) => (value.trim() === '' ? [] : [{ name, value }])),
        ])
      : await deviceSend(form.method, form.path, parts);
    setBusy(false);
    setRefusal(answer.refusal);
    if (answer.refusal !== null) return;
    if (form.success !== '') notice.show(form.success, null);
    saved(values);
    if (sending) onUploaded();
  };
  const submit = () => {
    const missing = missingField(form, values, files);
    if (missing !== undefined) return setRefusal({ field: missing.name, message: missing.type === 'file' ? 'Choose a file.' : 'Fill this in.' });
    return form.confirm === '' ? void send() : setAsking(true);
  };
  const elsewhere = refusal !== null && !form.fields.some((field) => field.name === refusal.field && field.type !== 'select' && field.type !== 'checkbox');
  return (
    <div className="flex flex-col gap-3 px-list py-2">
      {form.fields.map((field) => (
        <FieldInput key={field.name} field={field} value={values[field.name] ?? field.value} refusal={refusal} onValue={set(field.name)} onFile={(file) => setFiles({ ...files, [field.name]: file })} />
      ))}
      {form.note !== '' ? (
        <Text typography="bodyMedium" color={muted}>
          {form.note}
        </Text>
      ) : null}
      {elsewhere ? (
        <div role="alert">
          <Text typography="bodyMedium" color={md('error')}>
            {refusal.message}
          </Text>
        </div>
      ) : null}
      <div>
        <FilledTonalButton enabled={!busy} onClick={submit}>
          {busy && sending ? 'Uploading…' : form.label}
        </FilledTonalButton>
      </div>
      {asking ? <ConfirmDialog title={form.label} text={form.confirm} confirm={form.label} onConfirm={() => void send()} onDismiss={() => setAsking(false)} /> : null}
    </div>
  );
};

const FormAction = ({ form }: { form: PageForm }) => <ActionButton label={form.label} tonal={!form.danger} request={formRequest(form)} success={form.success} confirm={formConfirm(form)} />;

const FormView = ({ form }: { form: PageForm }) =>
  form.fields.length > 0 ? (
    <FieldsForm form={form} />
  ) : (
    <div className="flex flex-wrap items-center gap-2 px-list py-2">
      <FormAction form={form} />
    </div>
  );

const ItemRow = ({ item }: { item: PageItem }) => {
  const plain = item.actions.filter((action) => action.fields.length === 0);
  return (
    <div role="group" aria-label={item.title}>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-list py-2">
        <div className="flex min-w-0 flex-1 basis-48 flex-col">
          <span className="flex items-baseline justify-between gap-3">
            <Text typography="bodyLarge" className="min-w-0 break-words">
              {item.title}
            </Text>
            {item.when !== '' ? (
              <Text typography="bodyMedium" className="shrink-0">
                {item.when}
              </Text>
            ) : null}
          </span>
          {item.lines.map((line) => (
            <Text key={line} typography="bodyMedium" color={muted} className="break-words whitespace-pre-line">
              {line}
            </Text>
          ))}
        </div>
        {item.badges.map((badge) => (
          <DeviceBadgeText key={badge.text} badge={badge} />
        ))}
        {plain.map((action) => (
          <FormAction key={action.label} form={action} />
        ))}
      </div>
      {item.actions
        .filter((action) => action.fields.length > 0)
        .map((action) => (
          <FieldsForm key={action.label} form={action} />
        ))}
    </div>
  );
};

const RowView = ({ block }: { block: Extract<PageBlock, { type: 'row' }> }) => (
  <div className="flex items-center gap-4 px-list py-2">
    <div className="flex min-w-0 flex-1 flex-col">
      <Text typography="bodyLarge" className="break-words">
        {block.title}
      </Text>
      {block.text !== '' ? (
        <Text typography="bodyMedium" color={muted} className="break-words">
          {block.text}
        </Text>
      ) : null}
    </div>
    {block.badge !== null ? <DeviceBadgeText badge={block.badge} /> : null}
    {block.signal !== null ? <Text typography="bodyLarge">{`${Math.round(block.signal)}%`}</Text> : null}
  </div>
);

const PageLinks = ({ links, place }: { links: readonly PageLink[]; place: Place }) => {
  const notice = useContext(LocalChangeNotice);
  const copy = (key: string) =>
    void copyToClipboard(entryLink(location.origin + location.pathname, place.path, key)).then(
      () => notice.show('Link copied — it opens straight here.', null),
      () => notice.show('Could not copy — select the text instead', null),
    );
  return (
    <div className="flex flex-wrap items-center gap-2 px-list py-2">
      {links.map((link) =>
        link.copy !== '' ? (
          <TextButton key={link.label} onClick={() => copy(link.copy)}>
            <MaterialIcon name="link" size={18} />
            {link.label}
          </TextButton>
        ) : (
          <LinkButton key={link.label} href={deviceUrl(link.path)} look="outlined" download>
            {link.label}
          </LinkButton>
        ),
      )}
    </div>
  );
};

const ToggleRow = ({ toggle }: { toggle: PageToggle }) => (
  <DeviceSwitchRow title={toggle.label} checked={toggle.on} on={formRequest(toggle.start)} off={formRequest(toggle.stop)} success={toggle.start.success} offSuccess={toggle.stop.success} />
);

const FoldedView = ({ block, place, anchor = block.key === '' ? undefined : entryAnchor(block.key) }: { block: FoldedBlock; place: Place; anchor?: string }) => (
  <PartDisclosure part={{ title: block.title, summary: block.text, badge: block.badge, open: block.open }} id={anchor} opened={place.opened}>
    <FoldedBody block={block} place={place} />
  </PartDisclosure>
);

const FoldedBody = ({ block, place }: { block: FoldedBlock; place: Place }) => (
  <>
    {block.toggle !== null ? <ToggleRow toggle={block.toggle} /> : null}
    <PageBlocks blocks={block.blocks} place={place} />
  </>
);

const PageBlocks = ({ blocks, place }: { blocks: readonly PageBlock[]; place: Place }) => {
  const [active, setActive] = useState<number | null>(null);
  return blocks.map((block, index) => <BlockView key={`${index}-${block.type}`} block={block} place={place} active={active} onActive={setActive} />);
};

const BlockView = ({ block, place, active, onActive }: { block: PageBlock; place: Place; active: number | null; onActive: (index: number | null) => void }): ReactNode => {
  switch (block.type) {
    case 'text':
      return <DeviceText text={block.text} />;
    case 'alert':
      return <DeviceNotice notice={block.notice} />;
    case 'row':
      return <RowView block={block} />;
    case 'details':
      return block.details.map((detail) => <DeviceFact key={detail.label} label={detail.label} value={detail.value} />);
    case 'chart':
      return <DeviceChart chart={block.chart} />;
    case 'list':
      return block.items.length === 0 ? <DeviceText text={block.text} /> : block.items.map((item, index) => <ItemRow key={`${index}-${item.title}`} item={item} />);
    case 'form':
      return <FormView form={block.form} />;
    case 'address':
      return <CopyRow label="Address" text={new URL(deviceUrl(block.path), location.href).href} />;
    case 'timeline':
      return <Timeline parts={block.parts} active={active} onActive={onActive} />;
    case 'lanes':
      return <Lanes extension={place.extension} lanes={block.lanes} active={active} />;
    case 'links':
      return <PageLinks links={block.links} place={place} />;
    case 'folded':
      return <FoldedView block={block} place={place} />;
  }
};

const EntriesSplit = ({ entries, place }: { entries: readonly FoldedBlock[]; place: Place }) => {
  const linked = entries.find((entry) => entryAnchor(entry.key) === place.opened);
  const [chosen, setChosen] = useState((linked ?? entries.find((entry) => entry.open))?.key ?? null);
  const shown = entries.find((entry) => entry.key === chosen);
  const picked = useRef<HTMLDivElement>(null);
  useEffect(() => void picked.current?.scrollIntoView({ block: 'nearest' }), []);
  return (
    <div className="grid grid-cols-[minmax(320px,2fr)_minmax(0,3fr)] items-start gap-6 px-list pb-4">
      <div role="list" aria-label="Entries" className="flex min-w-0 flex-col overflow-hidden rounded-shape-md bg-surface-container-low py-1">
        {entries.map((entry) => (
          <div role="listitem" key={entry.key} ref={entry.key === shown?.key ? picked : undefined}>
            <EntryPick entry={entry} chosen={entry.key === shown?.key} onPick={() => setChosen(entry.key)} />
          </div>
        ))}
      </div>
      {shown !== undefined ? (
        <section aria-label={shown.title} className="sticky top-0 flex max-h-[calc(100dvh-8rem)] min-w-0 flex-col overflow-hidden rounded-shape-md bg-surface-container-low">
          <div className="flex min-w-0 flex-col gap-1 border-b border-outline-variant px-5 py-4">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <Text typography="titleLarge">{shown.title}</Text>
              {shown.badge !== null ? <DeviceBadgeText badge={shown.badge} /> : null}
            </div>
            {shown.text !== '' ? (
              <Text typography="bodyMedium" color={muted}>
                {shown.text}
              </Text>
            ) : null}
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto pt-2 pb-4">
            <FoldedBody key={shown.key} block={shown} place={place} />
          </div>
        </section>
      ) : (
        <div className="grid min-h-40 place-items-center rounded-shape-md bg-surface-container-low px-list">
          <Text typography="bodyMedium">Pick an entry to see it here.</Text>
        </div>
      )}
    </div>
  );
};

const EntryPick = ({ entry, chosen, onPick }: { entry: FoldedBlock; chosen: boolean; onPick: () => void }) => (
  <button
    type="button"
    aria-current={chosen ? 'true' : undefined}
    onClick={onPick}
    className={`flex w-full items-center gap-3 border-l-[3px] px-4 py-2.5 text-left ${chosen ? 'border-primary bg-secondary-container' : 'border-transparent hover:bg-surface-container-high'}`}
  >
    <span className="flex min-w-0 flex-1 flex-col">
      <Text typography="titleSmall">{entry.title}</Text>
      {entry.text !== '' ? (
        <span title={entry.text} className="min-w-0">
          <Text typography="bodyMedium" color={muted} maxLines={1} ellipsis className="block">
            {entry.text}
          </Text>
        </span>
      ) : null}
    </span>
    {entry.badge !== null ? <DeviceBadgeText badge={entry.badge} /> : null}
  </button>
);

const SectionBlocks = ({ blocks, place }: { blocks: readonly PageBlock[]; place: Place }) => {
  const desktop = useDesktopLayout();
  const first = blocks.findIndex(isEntry);
  if (!desktop || first < 0) return <PageBlocks blocks={blocks} place={place} />;
  return (
    <>
      <PageBlocks blocks={blocks.slice(0, first)} place={place} />
      <EntriesSplit entries={blocks.filter(isEntry)} place={place} />
      <PageBlocks blocks={blocks.slice(first).filter((block) => !isEntry(block))} place={place} />
    </>
  );
};

const SectionView = ({ section, place }: { section: PageSection; place: Place }) =>
  section.title === '' ? (
    <SectionBlocks blocks={section.blocks} place={place} />
  ) : (
    <DeviceSection title={section.title}>
      <SectionBlocks blocks={section.blocks} place={place} />
    </DeviceSection>
  );

const Sections = ({ page, place }: { page: ExtensionPage; place: Place }) => {
  if (page.sections.length === 0) return <DeviceText text={NOTHING_SHOWN} />;
  const views = page.sections.map((section, index) => <SectionView key={`${index}-${section.title}`} section={section} place={place} />);
  const half = Math.ceil(views.length / 2);
  return views.length > 1 ? <DeviceColumns left={views.slice(0, half)} right={views.slice(half)} /> : views;
};

const NOT_INSTALLED = 'This extension is not installed on this device.';

const NOTHING_SHOWN = 'This extension shows nothing here right now.';

const Away = ({ name, href, onOpen }: { name: string; href: string; onOpen: (href: string) => void }) => (
  <>
    <DeviceNotice notice={{ level: DeviceLevel.Warn, text: `${name} is not running.` }} />
    <div className="px-list">
      <TextButton onClick={() => onOpen(href)}>Open the extension →</TextButton>
    </div>
  </>
);

const placeOf = (view: ExtensionPageView, path: string, href: string): Place => ({ extension: view.id, path, opened: openedSection(href) });

const extensionId = (path: string): string => decodeURIComponent(path.split('/')[2] ?? '');

const useExtension = (href: string, kind: 'extension' | 'extensionpage') => {
  const path = new URL(href, 'http://device').pathname;
  const page = `${kind}?id=${encodeURIComponent(extensionId(path))}`;
  return { path, page, view: useDeviceView(page, parseExtensionPage) };
};

export const ExtensionMenuScreen = ({ href, onOpen }: DeviceScreenProps) => {
  const { path, page, view } = useExtension(href, 'extensionpage');
  if (view === null) return <DeviceWaiting page={page} />;
  if (!view.installed) return <DeviceNotice notice={{ level: DeviceLevel.Neutral, text: NOT_INSTALLED }} />;
  if (view.page === null) return <Away name={view.name} href={view.settings} onOpen={onOpen} />;
  return <Sections page={view.page} place={placeOf(view, path, href)} />;
};

export const ExtensionSettingsScreen = ({ href }: DeviceScreenProps) => {
  const { path, page, view } = useExtension(href, 'extension');
  if (view === null) return <DeviceWaiting page={page} />;
  if (!view.installed) return <DeviceNotice notice={{ level: DeviceLevel.Neutral, text: NOT_INSTALLED }} />;
  if (view.page === null)
    return (
      <>
        <DeviceNotice notice={{ level: DeviceLevel.Warn, text: `${view.name} is not running.` }} />
        <div className="px-list py-2">
          <ActionButton label="Start" request={{ method: 'POST', path: `/api/v1/extensions/${encodeURIComponent(view.id)}/start` }} success={`${view.name} started.`} />
        </div>
      </>
    );
  return (
    <>
      {view.page.status.text !== '' ? (
        <div className="px-list pt-4">
          <DeviceBadgeText badge={view.page.status} />
        </div>
      ) : null}
      <Sections page={view.page} place={placeOf(view, path, href)} />
    </>
  );
};

export const CameraExtensions = ({ camera, extensions, opened, onOpen }: { camera: string; extensions: readonly CameraExtension[]; opened: string; onOpen: (href: string) => void }) =>
  extensions.flatMap((extension) =>
    extension.running
      ? extension.blocks.map((block) => (
          <FoldedView
            key={cameraAnchor(extension.id, block.key)}
            block={block}
            place={{ extension: extension.id, path: `/settings/camera?camera=${encodeURIComponent(camera)}`, opened }}
            anchor={cameraAnchor(extension.id, block.key)}
          />
        ))
      : [
          <PartDisclosure key={extension.id} part={{ title: extension.name, summary: 'Not running.', badge: null, open: false }} id={cameraAnchor(extension.id, '')} opened={opened}>
            <Away name={extension.name} href={extension.href} onOpen={onOpen} />
          </PartDisclosure>,
        ],
  );

export const ExtensionRows = ({ extensions, onOpen }: { extensions: readonly DeviceExtension[]; onOpen: (href: string) => void }) => {
  const { origin } = useDeviceReading();
  const served = useValue(deviceServed);
  return (
    <>
      {extensions.map((extension) => (
        <div key={extension.id} className="flex min-h-14 items-center gap-3 px-list">
          <button type="button" onClick={() => onOpen(`/extensions/${encodeURIComponent(extension.id)}/settings`)} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 text-left hover:bg-[color-mix(in_srgb,var(--md-on-surface)_8%,transparent)]">
            <MaterialIcon name="extension" size={24} />
            <Text typography="bodyLarge" maxLines={1} ellipsis className="min-w-0 flex-1">
              {extension.name}
            </Text>
            <Text typography="bodyLarge" color={levelColor(extension.level)} className="shrink-0">
              {extension.state}
            </Text>
            <MaterialIcon name="chevron_right" size={24} />
          </button>
          {served && extension.port !== null ? (
            <LinkButton href={extensionPage(origin, extension.port)} external>
              Open<span className="sr-only"> {extension.name}</span>
            </LinkButton>
          ) : null}
        </div>
      ))}
      <div className="flex min-h-14 items-center px-list">
        <LinkButton href={deviceUrl('/extensions')} external>
          {extensions.length === 0 ? 'Get extensions' : 'Manage extensions'}
        </LinkButton>
      </div>
    </>
  );
};

export const ExtensionsScreen = ({ onOpen }: DeviceScreenProps) => {
  const extensions = useDeviceView('extensions', parseExtensionList);
  if (extensions === null) return <DeviceWaiting page="extensions" />;
  return <ExtensionRows extensions={extensions} onOpen={onOpen} />;
};
