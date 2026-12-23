import React, { useEffect, useRef, useState } from 'react';
import { ArrowDown, RefreshCw } from 'lucide-react';
import { Language } from '../types';

interface PullToRefreshContainerProps {
  onRefresh: () => Promise<unknown>;
  language: Language;
  className?: string;
  children: React.ReactNode;
}

const PULL_THRESHOLD = 56;
const MAX_PULL_DISTANCE = 84;
const ACTIVATION_DEADZONE = 12;

function shouldIgnorePullTarget(target: EventTarget | null): boolean {
  if (!(target instanceof Element)) return false;
  return Boolean(
    target.closest(
      '.leaflet-container, [role="dialog"], [aria-modal="true"], input, textarea, select, [contenteditable="true"], [data-no-pull-refresh="true"]'
    )
  );
}

/**
 * Reusable scrollable `<main>` container with mobile pull-to-refresh gesture support.
 * Only activates when scrolled to the top (`scrollTop <= 1`) and outside interactive
 * inputs, modals, or Leaflet map canvases.
 */
export const PullToRefreshContainer: React.FC<PullToRefreshContainerProps> = ({
  onRefresh,
  language,
  className = '',
  children,
}) => {
  const scrollRef = useRef<HTMLElement | null>(null);
  const [pullDistance, setPullDistance] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);

  const onRefreshRef = useRef(onRefresh);
  onRefreshRef.current = onRefresh;
  const refreshingRef = useRef(false);
  refreshingRef.current = isRefreshing;

  const gestureRef = useRef({
    tracking: false,
    engaged: false,
    startX: 0,
    startY: 0,
    distance: 0,
  });

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    const resetGesture = () => {
      gestureRef.current.tracking = false;
      gestureRef.current.engaged = false;
      gestureRef.current.distance = 0;
      if (!refreshingRef.current) {
        setPullDistance(0);
      }
    };

    const handleTouchStart = (e: TouchEvent) => {
      if (refreshingRef.current || e.touches.length !== 1) return;
      if (el.scrollTop > 1 || shouldIgnorePullTarget(e.target)) return;

      const touch = e.touches[0];
      gestureRef.current = {
        tracking: true,
        engaged: false,
        startX: touch.clientX,
        startY: touch.clientY,
        distance: 0,
      };
    };

    const handleTouchMove = (e: TouchEvent) => {
      const g = gestureRef.current;
      if (!g.tracking || refreshingRef.current || e.touches.length !== 1) return;

      const touch = e.touches[0];
      const dx = touch.clientX - g.startX;
      const dy = touch.clientY - g.startY;

      if (!g.engaged) {
        if (el.scrollTop > 1 || dy < -4 || Math.abs(dx) > Math.abs(dy)) {
          resetGesture();
          return;
        }
        if (dy > ACTIVATION_DEADZONE && dy > Math.abs(dx) * 1.25) {
          g.engaged = true;
        } else {
          return;
        }
      }

      if (el.scrollTop > 1 || dy <= 0) {
        resetGesture();
        return;
      }

      if (e.cancelable) {
        e.preventDefault();
      }
      const nextDist = Math.min(MAX_PULL_DISTANCE, Math.round((dy - ACTIVATION_DEADZONE) * 0.5));
      g.distance = nextDist;
      setPullDistance(nextDist);
    };

    const handleTouchEnd = () => {
      const g = gestureRef.current;
      if (!g.tracking) return;

      const shouldRefresh = g.engaged && g.distance >= PULL_THRESHOLD && !refreshingRef.current;
      g.tracking = false;
      g.engaged = false;
      g.distance = 0;

      if (!shouldRefresh) {
        setPullDistance(0);
        return;
      }

      refreshingRef.current = true;
      setIsRefreshing(true);
      setPullDistance(48);

      Promise.resolve(onRefreshRef.current())
        .catch(() => {
          // Errors are handled gracefully by caller
        })
        .finally(() => {
          refreshingRef.current = false;
          setIsRefreshing(false);
          setPullDistance(0);
        });
    };

    el.addEventListener('touchstart', handleTouchStart, { passive: true });
    el.addEventListener('touchmove', handleTouchMove, { passive: false });
    el.addEventListener('touchend', handleTouchEnd, { passive: true });
    el.addEventListener('touchcancel', resetGesture, { passive: true });

    return () => {
      el.removeEventListener('touchstart', handleTouchStart);
      el.removeEventListener('touchmove', handleTouchMove);
      el.removeEventListener('touchend', handleTouchEnd);
      el.removeEventListener('touchcancel', resetGesture);
    };
  }, []);

  const isVisible = isRefreshing || pullDistance > 0;
  const isReady = pullDistance >= PULL_THRESHOLD;
  const indicatorHeight = isRefreshing ? 48 : pullDistance;

  return (
    <main ref={scrollRef} className={`${className} overscroll-y-contain`}>
      <div
        aria-live="polite"
        style={{ height: `${indicatorHeight}px` }}
        className={`w-full overflow-hidden flex items-center justify-center shrink-0 transition-[height,opacity] ${
          gestureRef.current.engaged ? 'duration-0' : 'duration-200 ease-out'
        } ${isVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}
      >
        <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[var(--mnp-surface)] border border-[var(--mnp-border)] shadow-xs text-[11px] font-bold text-[var(--mnp-primary)]">
          {isRefreshing ? (
            <RefreshCw className="w-3.5 h-3.5 animate-spin shrink-0" />
          ) : (
            <ArrowDown
              className={`w-3.5 h-3.5 shrink-0 transition-transform duration-150 ${
                isReady ? 'rotate-180' : ''
              }`}
            />
          )}
          <span>
            {isRefreshing
              ? language === 'hi'
                ? 'डेटा अपडेट हो रहा है...'
                : 'Refreshing...'
              : isReady
                ? language === 'hi'
                  ? 'अपडेट करने के लिए छोड़ें'
                  : 'Release to refresh'
                : language === 'hi'
                  ? 'रीफ़्रेश करने के लिए नीचे खींचें'
                  : 'Pull down to refresh'}
          </span>
        </div>
      </div>
      {children}
    </main>
  );
};
