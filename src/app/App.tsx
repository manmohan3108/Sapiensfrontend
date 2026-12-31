import { useEffect } from 'react';
import { CompanionBadgeProvider } from './components/customer/CompanionBadge';
import { PresentationProvider } from './contexts/PresentationContext';
import { RouterProvider } from 'react-router';
import { RateLimitNotice } from './components/RateLimitNotice';
import { router } from './routes';
import { Toaster } from './components/ui/sonner';
import { ThemeProvider } from './contexts/ThemeContext';
import { AuthProvider } from './contexts/AuthContext';
import { BackendUnavailableScreen } from './components/BackendUnavailableScreen';
import { NavigationStateProvider } from './components/navigation/NavigationState';

export default function App() {
  useEffect(() => {
    const manifest = document.createElement('link');
    manifest.rel = 'manifest';
    manifest.href = '/companion.webmanifest';
    const icon = document.createElement('link');
    icon.rel = 'apple-touch-icon';
    icon.href = '/concepts/sapiens-core-orange.png';
    const title = document.createElement('meta');
    title.name = 'apple-mobile-web-app-title';
    title.content = 'Companion';
    const remove = () => { manifest.remove(); icon.remove(); title.remove(); };
    const sync = () => {
      const { pathname } = router.state.location;
      if (/^\/companion(?:\/|$)/.test(pathname)) {
        if (!manifest.isConnected) document.head.append(manifest, icon, title);
      } else if (manifest.isConnected) remove();
    };
    sync();
    const unsubscribe = router.subscribe(sync);
    return () => { unsubscribe(); remove(); };
  }, []);
  return (
    <ThemeProvider>
      <AuthProvider>
        <CompanionBadgeProvider>
          <PresentationProvider><NavigationStateProvider><RouterProvider router={router} /></NavigationStateProvider></PresentationProvider>
        </CompanionBadgeProvider>
        <Toaster richColors position="bottom-right" closeButton />
        <BackendUnavailableScreen />
        <RateLimitNotice />
      </AuthProvider>
    </ThemeProvider>
  );
}
