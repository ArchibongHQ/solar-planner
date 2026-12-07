/**
 * Reveal — stepped entrance for Read pages (Real Builds, How it works,
 * Scam watch, Scenarios).
 *
 * One IntersectionObserver per instance: the element starts transparent
 * (and 16px low for the 'up' variant) and gains `reveal-visible` the
 * first time it enters the viewport. That is the whole scroll treatment
 * on these pages — an entrance, not a scrub: nothing here is driven by
 * the scroll position itself. Operate surfaces (Planner, Compare,
 * Money, System, Dashboard, Prices) never use this component.
 *
 * Default-visible: the hidden state lives in the `reveal-armed` class,
 * added only when JavaScript runs and an IntersectionObserver exists —
 * so if the script fails, the observer is missing, or the observer
 * never fires, the content renders visible instead of stuck hidden.
 * (The app itself is a client-rendered SPA, so a fully JS-disabled
 * load renders nothing at all; this fix covers the JS-runs cases and
 * any future prerendered HTML. Full no-JS rendering would need
 * prerendering/SSR and is out of scope.)
 *
 * Motion budget: transform + opacity only, 300ms entrance (the Design
 * Taste gate caps reveals at 300ms), stagger in 60ms steps capped at
 * 300ms. Under `prefers-reduced-motion` the token file's block renders
 * the final state instantly and nothing stays hidden. When
 * IntersectionObserver is unavailable the content renders visible
 * immediately.
 */
import { useEffect, useRef, useState, type ReactNode } from 'react';

export default function Reveal({
  children,
  className = '',
  variant = 'up',
  stagger = 0,
}: {
  children: ReactNode;
  className?: string;
  /** 'up' rises 16px while fading in; 'fade' only fades. */
  variant?: 'up' | 'fade';
  /** Stagger step 0–5 (60ms each, max 300ms). */
  stagger?: number;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(
    () => typeof IntersectionObserver === 'undefined',
  );
  /** Armed only when JavaScript runs and an observer exists — the CSS
      default is visible, so an unarmed reveal can never stick hidden. */
  const [armed] = useState(
    () =>
      typeof window !== 'undefined' &&
      typeof IntersectionObserver !== 'undefined',
  );

  useEffect(() => {
    if (typeof IntersectionObserver === 'undefined') return;
    const el = ref.current;
    if (!el) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setVisible(true);
          observer.disconnect();
        }
      },
      { threshold: 0.15, rootMargin: '0px 0px -8% 0px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const step = Math.max(0, Math.min(5, Math.floor(stagger)));
  return (
    <div
      ref={ref}
      className={`reveal${armed ? ' reveal-armed' : ''}${variant === 'fade' ? ' reveal-fade' : ''}${visible ? ' reveal-visible' : ''}${className ? ` ${className}` : ''}`}
      style={step > 0 ? { transitionDelay: `${step * 60}ms` } : undefined}
    >
      {children}
    </div>
  );
}
