import { useLayoutEffect, useRef, useState } from 'react';
import Box from '@mui/material/Box';
import { motion, transition } from '../../theme/tokens';

/**
 * The selected segment's fill, drawn once behind a segmented control and slid to whichever option is checked, so a
 * new pick glides across instead of jumping. Place it as the first child of the (position: relative) control; the
 * options keep their own text and get a transparent background when selected. It follows `aria-checked="true"`.
 */
export function SegmentPill({ color, inset = 2, radius = 6 }: { color: string; inset?: number; radius?: number }) {
  const ref = useRef<HTMLSpanElement>(null);
  const [rect, setRect] = useState<{ left: number; width: number } | null>(null);
  /** Off for the first paint, so the pill starts in place rather than sliding in from the left. */
  const [animate, setAnimate] = useState(false);

  useLayoutEffect(() => {
    const parent = ref.current?.parentElement;
    if (!parent) return undefined;
    const measure = () => {
      const on = parent.querySelector<HTMLElement>('[aria-checked="true"]');
      setRect(on ? { left: on.offsetLeft, width: on.offsetWidth } : null);
    };
    measure();
    const mo = new MutationObserver(measure);
    mo.observe(parent, { subtree: true, attributes: true, attributeFilter: ['aria-checked'] });
    const ro = new ResizeObserver(measure);
    ro.observe(parent);
    const frame = requestAnimationFrame(() => setAnimate(true));
    return () => {
      mo.disconnect();
      ro.disconnect();
      cancelAnimationFrame(frame);
    };
  }, []);

  return (
    <Box
      ref={ref}
      component="span"
      aria-hidden
      sx={{
        position: 'absolute',
        top: inset,
        bottom: inset,
        left: 0,
        width: rect?.width ?? 0,
        transform: `translateX(${rect?.left ?? 0}px)`,
        opacity: rect ? 1 : 0,
        borderRadius: `${radius}px`,
        bgcolor: color,
        pointerEvents: 'none',
        transition: animate ? transition(['transform', 'width', 'opacity'], motion.base) : 'none',
      }}
    />
  );
}
