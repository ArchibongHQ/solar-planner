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
 * Motion budget: transform + opacity only, 500ms entrance, stagger in
 * 60ms steps capped at 300ms. Under `prefers-reduced-motion` the global
 * rule in index.css kills the transition, so the class change applies
 * instantly and nothing stays hidden. When IntersectionObserver is
 * unavailable the content renders visible immediately.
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
      className={`reveal${variant === 'fade' ? ' reveal-fade' : ''}${visible ? ' reveal-visible' : ''}${className ? ` ${className}` : ''}`}
      style={step > 0 ? { transitionDelay: `${step * 60}ms` } : undefined}
    >
      {children}
    </div>
  );
}
