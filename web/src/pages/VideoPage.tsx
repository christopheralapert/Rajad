import { useTranslation } from 'react-i18next';

export function VideoPage() {
  const { t } = useTranslation();
  const base = import.meta.env.BASE_URL;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <h1 className="text-3xl font-semibold mb-2">{t('video.title')}</h1>
      <p className="text-gray-600 max-w-2xl">{t('video.subtitle')}</p>

      <div className="mt-6 bg-white border rounded-2xl overflow-hidden shadow-sm">
        <div className="p-4 border-b font-medium">{t('video.playerTitle')}</div>
        <div className="p-4">
          <video
            className="w-full rounded-xl"
            controls
            preload="metadata"
            poster={`${base}images/hero.jpg`}
          >
            <source src={`${base}media/estonia-trails-demo.mp4`} type="video/mp4" />
            {t('video.noSupport')}
          </video>
        </div>
      </div>
    </div>
  );
}
