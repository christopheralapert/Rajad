import { useLayoutEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { BrowserRouter, Routes, Route, Link, useLocation, useMatch } from 'react-router-dom';
import { Navigation } from './components/Navigation';
import { HomePage } from './pages/HomePage';
import { MapPage } from './pages/MapPage';
import { FilterPage } from './pages/FilterPage';
import { FeedbackPage } from './pages/FeedbackPage';
import { VideoPage } from './pages/VideoPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { Toaster } from './components/ui/sonner';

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
  const { t } = useTranslation();
  const isMap = useMatch('/map');

  return (
    <div className={isMap ? 'flex h-dvh flex-col overflow-hidden' : 'min-h-screen bg-gray-50'}>
      <Navigation />
      <Routes>
        <Route path="/" element={<HomePage />} />
        <Route path="/map" element={<MapPage />} />
        <Route path="/filter" element={<FilterPage />} />
        <Route path="/feedback" element={<FeedbackPage />} />
        <Route path="/video" element={<VideoPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Routes>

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
