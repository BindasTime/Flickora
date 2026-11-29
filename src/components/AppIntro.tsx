import { useEffect, useState } from 'react';
import { useApp } from '../state/AppState';
import { LottieView } from './LottieView';
import splashLottie from '../assets/splash-lottie.json';

/**
 * Animated brand hand-off between the Android system splash and the app UI.
 * Combines a Lottie orbital/pulse animation with the app icon so the startup
 * mark stays modern and aligned with the rest of the app.
 */
export function AppIntro() {
  const { ready, settings } = useApp();
  const [done, setDone] = useState(false);

  useEffect(() => {
    if (!ready) return undefined;
    const duration = settings.reduceMotion ? 420 : 1650;
    const timer = window.setTimeout(() => setDone(true), duration);
    return () => window.clearTimeout(timer);
  }, [ready, settings.reduceMotion]);

  if (done) return null;

  return (
    <div className={`app-intro${settings.reduceMotion ? ' reduced' : ''}`} aria-hidden="true">
      <div className="app-intro-glow" />
      <div className="app-intro-stage">
        <LottieView animationData={splashLottie} className="app-intro-lottie" size={210} />
        <img src={`${import.meta.env.BASE_URL}logo.png`} alt="" className="app-intro-logo" />
      </div>
      <span className="app-intro-caption">FLICKORA</span>
      <div className="app-intro-bar">
        <span />
      </div>
    </div>
  );
}
