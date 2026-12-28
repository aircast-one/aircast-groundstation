// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { useRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Qgc } from '@/bridge/Qgc';
import { CAMERA_START_ZOOM, CAMERA_STOP_ZOOM, usePinchZoom } from '@/ui/VideoSurface';

const Picture = ({ zoomable }: { zoomable: boolean }) => {
  const node = useRef<HTMLDivElement>(null);
  return <div ref={node} data-testid="picture" {...usePinchZoom(zoomable, node)} />;
};

const invoke = vi.spyOn(Qgc, 'invoke');
const picture = () => screen.getByTestId('picture');
const touch = (pointerId: number, clientX: number) => ({ pointerId, clientX, clientY: 0 });
const spreadFingers = () => {
  fireEvent.pointerDown(picture(), touch(1, 100));
  fireEvent.pointerDown(picture(), touch(2, 200));
  fireEvent.pointerMove(picture(), touch(2, 250));
  fireEvent.pointerMove(picture(), touch(2, 400));
};

describe('PinchZoom', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    invoke.mockReset().mockResolvedValue(true);
  });
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('zooms from the first movement until one finger lifts', () => {
    render(<Picture zoomable />);
    spreadFingers();
    expect(invoke.mock.calls).toEqual([[CAMERA_START_ZOOM, 1]]);
    fireEvent.pointerUp(picture(), touch(2, 400));
    expect(invoke.mock.lastCall).toEqual([CAMERA_STOP_ZOOM]);
    fireEvent.pointerUp(picture(), touch(1, 100));
    expect(invoke).toHaveBeenCalledTimes(2);
  });

  it('stops when the browser takes the touch away or the camera goes', () => {
    const { rerender } = render(<Picture zoomable />);
    spreadFingers();
    fireEvent.pointerCancel(picture(), touch(1, 100));
    expect(invoke.mock.lastCall).toEqual([CAMERA_STOP_ZOOM]);
    fireEvent.pointerCancel(picture(), touch(2, 400));
    spreadFingers();
    expect(invoke.mock.lastCall).toEqual([CAMERA_START_ZOOM, 1]);
    rerender(<Picture zoomable={false} />);
    expect(invoke.mock.lastCall).toEqual([CAMERA_STOP_ZOOM]);
  });

  it('a trackpad pinch zooms out until the wheel falls quiet', () => {
    render(<Picture zoomable />);
    [1, 2, 3, 4].map(() => {
      fireEvent.wheel(picture(), { ctrlKey: true, deltaY: 30 });
      act(() => void vi.advanceTimersByTime(100));
      return null;
    });
    expect(invoke.mock.calls).toEqual([[CAMERA_START_ZOOM, -1]]);
    act(() => void vi.advanceTimersByTime(300));
    expect(invoke.mock.lastCall).toEqual([CAMERA_STOP_ZOOM]);
  });
});
