import { Component, lazy, Suspense, useLayoutEffect, type ReactNode } from 'react';
import { useTranslation } from 'react-i18next';
import { BrowserRouter, Routes, Route, Link, useLocation, useMatch } from 'react-router-dom';
import { Navigation } from './components/Navigation';
import { HomePage } from './pages/HomePage';
import { FilterPage } from './pages/FilterPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { Toaster } from './components/ui/sonner';
import { LoadStatus } from './components/LoadStatus';

const MapPage = lazy(() => import('./pages/MapPage').then(m => ({ default: m.MapPage })));
const FeedbackPage = lazy(() => import('./pages/FeedbackPage').then(m => ({ default: m.FeedbackPage })));
const VideoPage = lazy(() => import('./pages/VideoPage').then(m => ({ default: m.VideoPage })));

class PageBoundary extends Component<{ children: ReactNode }> {
  state = { failed: false };

  static getDerivedStateFromError() {
    return { failed: true };
  }

  render() {
    return this.state.failed
      ? <LoadStatus loading={false} error reload={() => window.location.reload()} />
      : this.props.children;
  }
}

const titles: Record<string, string> = {
  '/': 'nav.home',
  '/map': 'nav.map',
  '/filter': 'nav.findTracks',
  '/feedback': 'nav.feedback',
  '/video': 'video.title',
};

function ScrollToTop() {
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  // If the app is hosted in a subfolder (e.g. https://domain.ee/Rajad/),
  // Vite sets import.meta.env.BASE_URL accordingly ("/Rajad/" in production).
  // BrowserRouter expects basename without a trailing slash.
  const baseUrl = import.meta.env.BASE_URL;
  const basename = baseUrl === '/' ? '' : baseUrl.replace(/\/$/, '');

  return (
    <BrowserRouter basename={basename}>
      <ScrollToTop />
      <AppLayout />
    </BrowserRouter>
  );
}

function AppLayout() {
  const { t, i18n } = useTranslation();
  const { pathname } = useLocation();
  useLayoutEffect(() => {
    document.documentElement.lang = i18n.resolvedLanguage ?? 'et';
    const page = titles[pathname.toLowerCase().replace(/\/+$/, '') || '/'] ?? 'notFound.title';
    document.title = t(page) + ' | ' + t('app.name');
    document.querySelector('meta[name="description"]')?.setAttribute('content', t('app.description'));
  }, [pathname, i18n.resolvedLanguage, t]);

  const isMap = useMatch('/map');

  return (
    <div className={isMap ? 'flex h-dvh flex-col overflow-hidden' : 'min-h-screen bg-gray-50'}>
      <a href="#content" className="sr-only focus:not-sr-only focus:fixed focus:z-[2000] focus:bg-white focus:p-3">
        {t('app.skip')}
      </a>
      <Navigation />
      <main id="content" tabIndex={-1} className={isMap ? 'flex flex-1 min-h-0' : undefined}>
        <PageBoundary key={pathname}>
          <Suspense fallback={<div role="status" className="p-4">{t('app.loading')}</div>}>
            <Routes>
              <Route path="/" element={<HomePage />} />
              <Route path="/map" element={<MapPage />} />
              <Route path="/filter" element={<FilterPage />} />
              <Route path="/feedback" element={<FeedbackPage />} />
              <Route path="/video" element={<VideoPage />} />
              <Route path="*" element={<NotFoundPage />} />
            </Routes>
          </Suspense>
        </PageBoundary>
      </main>

      {!isMap && <footer className="border-t bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-6 flex flex-col sm:flex-row gap-3 items-start sm:items-center justify-between">
          <div className="text-sm text-gray-600">© {new Date().getFullYear()} {t('app.name')}</div>
          <div className="flex flex-wrap gap-4 text-sm">
            <Link to="/video" className="text-green-700 hover:underline">{t('video.title')}</Link>
            <a
              href="https://rmk-loodusegakoos-veebikaart.rmk.ee/#/"
              target="_blank"
              rel="noreferrer"
              className="text-green-700 hover:underline"
            >
              {t('footer.rmkMap')}
            </a>
          </div>
        </div>
      </footer>}

      <Toaster />
    </div>
  );
}
