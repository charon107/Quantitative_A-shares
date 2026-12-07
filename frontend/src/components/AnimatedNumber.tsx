import { useEffect, useRef, useState } from "react";

interface AnimatedNumberProps {
  value: number | null | undefined;
  format: (v: number) => string;
  fallback?: string;
  duration?: number;
  className?: string;
}

/** 细腻的数值滚动过渡（ease-out cubic；在 prefers-reduced-motion 下自动直出） */
export function AnimatedNumber({
  value,
  format,
  fallback = "—",
  duration = 380,
  className = "",
}: AnimatedNumberProps) {
  const [display, setDisplay] = useState<number | null>(value ?? null);
  const prevRef = useRef<number | null>(value ?? null);

  useEffect(() => {
    if (value == null || !Number.isFinite(value)) {
      prevRef.current = null;
      setDisplay(null);
      return;
    }

    const reduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    if (reduced) {
      prevRef.current = value;
      setDisplay(value);
      return;
    }

    const from = prevRef.current ?? value * 0.92;
    const to = value;
    const start = performance.now();
    let raf = 0;

    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setDisplay(from + (to - from) * eased);
      if (t < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        prevRef.current = to;
      }
    };

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, duration]);

  return <span className={`nums ${className}`}>{display == null ? fallback : format(display)}</span>;
}
