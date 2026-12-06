import React from 'react';
import { act, render, screen } from '@testing-library/react';
import type { Mock } from 'vitest';
import DeferredBackground from '../../components/DeferredBackground';

describe('deferred backgrounds', () => {
  let callback: (entries: { isIntersecting: boolean }[]) => void;
  let observer: { observe: Mock<(element: Element) => void>; disconnect: Mock<() => void> };

  beforeEach(() => {
    observer = { observe: vi.fn<(element: Element) => void>(), disconnect: vi.fn<() => void>() };
    vi.stubGlobal('IntersectionObserver', class {
      constructor(fn: typeof callback, options: IntersectionObserverInit) {
        callback = fn;
        expect(options).toEqual({ rootMargin: '200px' });
        return observer;
      }
    });
  });

  afterEach(() => vi.unstubAllGlobals());

  it('keeps content mounted but only requests the background near the viewport', () => {
    render(<DeferredBackground image="/background.jpg" className={undefined}>Content</DeferredBackground>);
    const region = screen.getByText('Content');
    expect(observer.observe).toHaveBeenCalledWith(region);
    expect(region.style.backgroundImage).toBe('');

    act(() => callback([{ isIntersecting: false }]));
    expect(region.style.backgroundImage).toBe('');
    act(() => callback([{ isIntersecting: true }]));
    expect(region.style.backgroundImage).toContain('/background.jpg');
    expect(observer.disconnect).toHaveBeenCalled();
  });

  it('disconnects when unmounted before entering the viewport', () => {
    const { unmount } = render(<DeferredBackground image="/background.jpg" className={undefined}>Content</DeferredBackground>);
    unmount();
    expect(observer.disconnect).toHaveBeenCalled();
  });

  it('shows backgrounds on browsers without IntersectionObserver', () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    render(<DeferredBackground image="/background.jpg" className={undefined}>Content</DeferredBackground>);
    expect(screen.getByText('Content').style.backgroundImage).toContain('/background.jpg');
  });
});
