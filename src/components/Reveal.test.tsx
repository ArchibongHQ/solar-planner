// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import Reveal from './Reveal';

// Silence React's "not configured to support act(...)" warning in vitest.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;

let root: Root | null = null;
let container: HTMLDivElement | null = null;

beforeEach(() => {
  container = document.createElement('div');
  document.body.appendChild(container);
  root = createRoot(container);
});

afterEach(() => {
  act(() => {
    root?.unmount();
  });
  container?.remove();
  root = null;
  container = null;
  vi.unstubAllGlobals();
});

function renderReveal(props: { variant?: 'up' | 'fade'; stagger?: number } = {}) {
  act(() => {
    root!.render(
      <Reveal {...props}>
        <p>hello</p>
      </Reveal>,
    );
  });
  return container!.firstElementChild as HTMLElement;
}

/** Install a controllable IntersectionObserver and return its callback. */
function stubObserver() {
  let callback: IntersectionObserverCallback | null = null;
  const observe = vi.fn();
  const disconnect = vi.fn();
  vi.stubGlobal(
    'IntersectionObserver',
    class {
      constructor(cb: IntersectionObserverCallback) {
        callback = cb;
      }
      observe = observe;
      disconnect = disconnect;
      unobserve = vi.fn();
    },
  );
  return {
    observe,
    disconnect,
    fire: (intersecting: boolean) => {
      act(() => {
        callback!([{ isIntersecting: intersecting } as IntersectionObserverEntry], null as unknown as IntersectionObserver);
      });
    },
  };
}

describe('Reveal', () => {
  it('is visible immediately when IntersectionObserver is unavailable', () => {
    expect(typeof IntersectionObserver).toBe('undefined');
    const el = renderReveal();
    expect(el.className).toContain('reveal-visible');
    expect(el.textContent).toContain('hello');
  });

  it('starts hidden and reveals on intersection, then disconnects', () => {
    const observer = stubObserver();
    const el = renderReveal();
    expect(el.className).toContain('reveal-armed');
    expect(el.className).not.toContain('reveal-visible');
    expect(observer.observe).toHaveBeenCalledTimes(1);
    observer.fire(true);
    expect(el.className).toContain('reveal-visible');
    expect(observer.disconnect).toHaveBeenCalled();
  });

  it('is armed only when JavaScript runs with an observer — never stuck hidden without one', () => {
    const el = renderReveal();
    expect(typeof IntersectionObserver).toBe('undefined');
    expect(el.className).not.toContain('reveal-armed');
    expect(el.className).toContain('reveal-visible');
  });

  it('stays hidden when the observer reports no intersection', () => {
    const observer = stubObserver();
    const el = renderReveal();
    observer.fire(false);
    expect(el.className).not.toContain('reveal-visible');
    expect(observer.disconnect).not.toHaveBeenCalled();
  });

  it('caps the stagger delay at 300ms', () => {
    const el = renderReveal({ stagger: 99 });
    expect(el.style.transitionDelay).toBe('300ms');
    const noDelay = renderReveal({ stagger: 0 });
    expect(noDelay.style.transitionDelay).toBe('');
  });
});
