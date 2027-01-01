// @vitest-environment jsdom
import { Dialog } from '@base-ui/react';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ModalBottomSheet } from './Dialogs';

vi.mock('@base-ui/react', async (original) => {
  const real = await original<typeof import('@base-ui/react')>();
  return { ...real, Dialog: { ...real.Dialog, Root: vi.fn(real.Dialog.Root) } };
});

const Sheets = () => {
  const [status, setStatus] = useState(true);
  const [battery, setBattery] = useState(false);
  return status ? (
    <ModalBottomSheet label="Status" onDismissRequest={() => setStatus(false)}>
      <button type="button" onClick={() => setBattery(true)}>
        Battery
      </button>
      {battery ? (
        <ModalBottomSheet label="Battery" onDismissRequest={() => setBattery(false)}>
          100%
        </ModalBottomSheet>
      ) : null}
    </ModalBottomSheet>
  ) : null;
};

const shown = () => screen.queryAllByRole('dialog', { hidden: true }).map((it) => it.getAttribute('aria-label'));

const openBoth = async () => {
  render(<Sheets />);
  const statusChange = vi.mocked(Dialog.Root).mock.lastCall![0].onOpenChange!;
  await act(async () => void fireEvent.click(screen.getByRole('button', { name: 'Battery' })));
  expect(shown()).toEqual(['Status', 'Battery']);
  return statusChange;
};

const escape = () => act(async () => void fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' }));

describe('ModalBottomSheet', () => {
  afterEach(cleanup);

  it('closes one sheet per Escape, the top one first', async () => {
    await openBoth();
    await escape();
    expect(shown()).toEqual(['Status']);
    await escape();
    expect(shown()).toEqual([]);
  });

  it('an Escape that reaches the lower sheet while another opens over it closes the top one', async () => {
    const statusChange = await openBoth();
    await act(async () => statusChange(false, { reason: 'escape-key' } as Parameters<typeof statusChange>[1]));
    expect(shown()).toEqual(['Status']);
  });
});
