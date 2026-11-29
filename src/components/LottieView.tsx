import { useEffect, useRef } from 'react';
import lottie, { type AnimationItem } from 'lottie-web';
import { useApp } from '../state/AppState';

interface LottieViewProps {
  animationData: object;
  className?: string;
  loop?: boolean;
  size?: number;
}

/** Lightweight lottie-web wrapper that respects reduceMotion and cleans up on unmount. */
export function LottieView({ animationData, className = '', loop = true, size }: LottieViewProps) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const { settings } = useApp();

  useEffect(() => {
    const el = containerRef.current;
    if (!el) return undefined;

    const anim: AnimationItem = lottie.loadAnimation({
      container: el,
      renderer: 'svg',
      loop: settings.reduceMotion ? false : loop,
      autoplay: !settings.reduceMotion,
      animationData,
    });

    return () => {
      anim.destroy();
    };
  }, [animationData, loop, settings.reduceMotion]);

  return (
    <div
      ref={containerRef}
      className={className}
      aria-hidden="true"
      style={size ? { width: size, height: size } : undefined}
    />
  );
}
