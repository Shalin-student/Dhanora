import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';

export interface VirtualListProps<T> {
  items: readonly T[];
  itemHeight: number;
  viewportHeight?: number;
  overscan?: number;
  getKey: (item: T, index: number) => string;
  renderItem: (item: T, index: number) => React.ReactNode;
  ariaLabel?: string;
  className?: string;
  emptyState?: React.ReactNode;
}

/**
 * Windowed virtualized list keeping DOM row count O(viewportHeight / itemHeight)
 * (~15-30 nodes) even when scrolling across 10,000–50,000+ ledger entries at 60fps.
 */
export function VirtualList<T>({
  items,
  itemHeight,
  viewportHeight = 560,
  overscan = 6,
  getKey,
  renderItem,
  ariaLabel = 'Virtualized ledger entries',
  className = '',
  emptyState,
}: VirtualListProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const rafIdRef = useRef<number | null>(null);
  const latestScrollTopRef = useRef<number>(0);
  const [scrollTop, setScrollTop] = useState(0);

  useEffect(() => {
    return () => {
      if (rafIdRef.current !== null && typeof cancelAnimationFrame === 'function') {
        cancelAnimationFrame(rafIdRef.current);
      }
    };
  }, []);

  const onScroll = useCallback((e: React.UIEvent<HTMLDivElement>) => {
    const nextTop = e.currentTarget.scrollTop;
    latestScrollTopRef.current = nextTop;
    if (import.meta.env.MODE === 'test' || typeof requestAnimationFrame !== 'function') {
      setScrollTop(nextTop);
      return;
    }
    if (rafIdRef.current !== null) return;
    rafIdRef.current = requestAnimationFrame(() => {
      rafIdRef.current = null;
      setScrollTop(latestScrollTopRef.current);
    });
  }, []);

  const safeRowHeight = Math.max(24, itemHeight);
  const totalHeight = items.length * safeRowHeight;

  const { startIndex, endIndex } = useMemo(() => {
    if (items.length === 0) return { startIndex: 0, endIndex: -1 };
    const rawStart = Math.floor(scrollTop / safeRowHeight) - overscan;
    const start = Math.max(0, rawStart);
    const visibleCount = Math.ceil(viewportHeight / safeRowHeight) + overscan * 2;
    const end = Math.min(items.length - 1, start + visibleCount);
    return { startIndex: start, endIndex: end };
  }, [items.length, overscan, safeRowHeight, scrollTop, viewportHeight]);

  if (items.length === 0) {
    return <>{emptyState ?? null}</>;
  }

  const visibleSlice: React.ReactNode[] = [];
  for (let idx = startIndex; idx <= endIndex; idx += 1) {
    const item = items[idx];
    visibleSlice.push(
      <div
        key={getKey(item, idx)}
        role="listitem"
        aria-posinset={idx + 1}
        aria-setsize={items.length}
        data-virtual-index={idx}
        style={{
          position: 'absolute',
          top: 0,
          left: 0,
          right: 0,
          height: `${safeRowHeight}px`,
          transform: `translateY(${idx * safeRowHeight}px)`,
        }}
      >
        {renderItem(item, idx)}
      </div>
    );
  }

  return (
    <div
      ref={containerRef}
      role="list"
      aria-label={ariaLabel}
      onScroll={onScroll}
      tabIndex={0}
      style={{ height: `${viewportHeight}px`, overflowY: 'auto', position: 'relative' }}
      className={`focus-visible:outline-2 focus-visible:outline-accent-line ${className}`.trim()}
    >
      <div style={{ height: `${totalHeight}px`, position: 'relative', width: '100%' }}>
        {visibleSlice}
      </div>
    </div>
  );
}
