'use client';

// On wide screens the player list fills the window but never overhangs the games column.
import { useEffect, type RefObject } from 'react';

export function useListHeight(list: RefObject<HTMLDivElement | null>, grid: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    let frame = 0;
    const fit = () => {
      frame = 0;
      const element = list.current;
      if (!element) return;
      if (window.innerWidth < 901 || !grid.current) {
        element.style.maxHeight = '';
        return;
      }
      const top = Math.max(80, element.getBoundingClientRect().top);
      const bottom = grid.current.getBoundingClientRect().bottom;
      element.style.maxHeight = `${Math.max(220, Math.min(window.innerHeight - top - 16, bottom - top))}px`;
    };
    const schedule = () => {
      frame ||= requestAnimationFrame(fit);
    };
    // The games column grows as pages load, so watch its size too.
    const observer = new ResizeObserver(schedule);
    if (grid.current) observer.observe(grid.current);
    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', schedule);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener('scroll', schedule);
      window.removeEventListener('resize', schedule);
    };
  }, [list, grid]);
}
