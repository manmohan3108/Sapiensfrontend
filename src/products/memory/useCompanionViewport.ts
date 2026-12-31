import { useEffect } from 'react';

export function useCompanionViewport() {
  useEffect(() => {
    // Phone keyboards can shrink the visible viewport without changing 100dvh.
    const viewport = window.visualViewport;
    if (!viewport) return;
    const style = document.documentElement.style;
    let frame = 0;
    const sync = () => {
      frame = 0;
      if (viewport.scale !== 1 || viewport.height <= 0) return;
      // iOS can pan the visible area as well as shrink it during keyboard focus.
      const top = Math.max(0, viewport.offsetTop);
      style.setProperty('--companion-top', top + 'px');
      style.setProperty('--companion-height', viewport.height + 'px');
      style.setProperty('--companion-bottom', Math.max(0, window.innerHeight - viewport.height - top) + 'px');
    };
    const resize = () => {
      if (!frame) frame = requestAnimationFrame(sync);
    };
    sync();
    window.addEventListener('resize', resize);
    viewport.addEventListener('resize', resize);
    viewport.addEventListener('scroll', resize);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('resize', resize);
      viewport.removeEventListener('resize', resize);
      viewport.removeEventListener('scroll', resize);
      style.removeProperty('--companion-top');
      style.removeProperty('--companion-height');
      style.removeProperty('--companion-bottom');
    };
  }, []);
}
