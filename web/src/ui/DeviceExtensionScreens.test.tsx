// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { deviceCall, deviceSend, useDeviceView } from '@/ui/DeviceView';
import { useDesktopLayout } from '@/ui/DesktopLayout';
import { ExtensionMenuScreen, ExtensionSettingsScreen } from './DeviceExtensionScreens';

vi.mock('@/ui/DeviceView', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/ui/DeviceView')>()), deviceCall: vi.fn(), deviceSend: vi.fn(), useDeviceView: vi.fn() }));
vi.mock('@/ui/DesktopLayout', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/ui/DesktopLayout')>()), useDesktopLayout: vi.fn() }));

const call = vi.mocked(deviceCall);

const send = vi.mocked(deviceSend);

const props = (href: string, onOpen: (href: string) => void = vi.fn()) => ({ href, query: new URLSearchParams(), onOpen, onOpenFrom: vi.fn(), onClose: vi.fn() });

const serve = (view: object) => vi.mocked(useDeviceView).mockImplementation((_, parse) => parse({ id: 'kite', name: 'Kite', installed: true, running: true, settings: '/extensions/kite/settings', ...view }));

const paged = (...blocks: readonly object[]) => ({ page: { status: { text: '' }, sections: [{ title: '', blocks }] } });

describe('DeviceExtensionScreens', () => {
  beforeEach(() => {
    call.mockReset();
    call.mockResolvedValue(null);
    send.mockReset();
    send.mockResolvedValue({ refusal: null } as Awaited<ReturnType<typeof deviceSend>>);
    vi.mocked(useDesktopLayout).mockReturnValue(false);
    Element.prototype.scrollIntoView = vi.fn();
  });
  afterEach(cleanup);

  it('asks for what is missing, then sends the form', async () => {
    serve(paged({ type: 'form', form: { label: 'Save', method: 'PUT', path: '/api/v1/extensions/kite/settings', fields: [{ name: 'channel', label: 'Channel', type: 'text', required: true }] } }));
    render(<ExtensionSettingsScreen {...props('/extensions/kite/settings')} />);

    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getByText('Fill this in.')).toBeTruthy();
    expect(send).not.toHaveBeenCalled();

    fireEvent.change(screen.getByRole('textbox', { name: 'Channel' }), { target: { value: '165' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    await waitFor(() => expect(send).toHaveBeenCalledWith('PUT', '/api/v1/extensions/kite/settings', { channel: '165' }));
  });

  it('asks before an action that wants a confirmation', async () => {
    serve(paged({ type: 'form', form: { label: 'Erase', method: 'DELETE', path: '/api/v1/extensions/kite/log', confirm: 'Erase the log?', danger: true } }));
    render(<ExtensionSettingsScreen {...props('/extensions/kite/settings')} />);

    fireEvent.click(screen.getByRole('button', { name: 'Erase' }));
    expect(await screen.findByText('Erase the log?')).toBeTruthy();
    expect(call).not.toHaveBeenCalled();
  });

  it('offers to start an extension that is stopped', async () => {
    serve({ running: false });
    render(<ExtensionSettingsScreen {...props('/extensions/kite/settings')} />);

    expect(screen.getByText('Kite is not running.')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Start' }));
    await waitFor(() => expect(call.mock.calls[0]?.slice(0, 2)).toEqual(['POST', '/api/v1/extensions/kite/start']));
  });

  it('a stopped extension sends its menu page to its settings', () => {
    serve({ running: false });
    const onOpen = vi.fn();
    render(<ExtensionMenuScreen {...props('/extensions/kite', onOpen)} />);

    fireEvent.click(screen.getByRole('button', { name: /Open the extension/ }));
    expect(onOpen).toHaveBeenCalledWith('/extensions/kite/settings');
  });

  it('on a desktop the linked entry opens beside the list', () => {
    vi.mocked(useDesktopLayout).mockReturnValue(true);
    serve(paged({ type: 'folded', key: 'a', title: 'First', open: true, blocks: [{ type: 'text', text: 'about a' }] }, { type: 'folded', key: 'b', title: 'Second', blocks: [{ type: 'text', text: 'about b' }] }));
    render(<ExtensionMenuScreen {...props('/extensions/kite#entry-b')} />);

    expect(within(screen.getByRole('region', { name: 'Second' })).getByText('about b')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /^First/ }));
    expect(within(screen.getByRole('region', { name: 'First' })).getByText('about a')).toBeTruthy();
  });
});
