import { useEffect, useRef } from 'react';
import { Outlet, useLocation, useNavigate } from 'react-router-dom';
import { MobileHeader } from './MobileHeader';
import { BottomNav } from './BottomNav';
import { Toasts } from './Toasts';
import { AppIntro } from './AppIntro';
import { Onboarding } from './Onboarding';
import { UpdatePrompt } from './UpdatePrompt';
import { AiFinderWidget } from './AiFinderWidget';
import { GitHubStarPrompt } from './GitHubStarPrompt';
import { DonatePrompt } from './DonatePrompt';
import { useApp } from '../state/AppState';

export function Layout() {
  const location = useLocation();
  const navigate = useNavigate();
  const { settings, ready } = useApp();
  const scroller = useRef<HTMLElement | null>(null);

  useEffect(() => {
    scroller.current?.scrollTo({ top: 0 });
  }, [location.pathname]);

  useEffect(() => {
    const onAndroidBack = () => {
      if (location.pathname.startsWith('/watch/')) {
        window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
      } else if (location.pathname !== '/') {
        navigate(-1);
      }
      // At the home route, consume back instead of letting Android close the app.
    };
    window.addEventListener('hf:android-back', onAndroidBack);
    return () => window.removeEventListener('hf:android-back', onAndroidBack);
  }, [location.pathname, navigate]);

  useEffect(() => {
    if (location.pathname !== '/') return;
    const keepHomeInHistory = () => window.history.pushState({ haseebflixHome: true }, '', window.location.href);
    if (!window.history.state?.haseebflixHome) keepHomeInHistory();
    window.addEventListener('popstate', keepHomeInHistory);
    return () => window.removeEventListener('popstate', keepHomeInHistory);
  }, [location.pathname]);

  return (
    <div className="mobile-app-shell">
      <main className="mobile-main-scroll" ref={scroller}>
        <div className="mobile-main-inner">
          <MobileHeader />
          <div className="page-transition" key={location.pathname}>
            <Outlet />
          </div>
        </div>
      </main>
      <BottomNav />
      <AiFinderWidget />
      <GitHubStarPrompt />
      <DonatePrompt />
      <Toasts />
      <UpdatePrompt />
      <Onboarding open={ready && !settings.onboarded} onClose={() => {}} />
      <AppIntro />
    </div>
  );
}
