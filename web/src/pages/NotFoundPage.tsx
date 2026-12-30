import { useTranslation } from 'react-i18next';
import { Link } from 'react-router-dom';

export function NotFoundPage() {
  const { t } = useTranslation();

  return (
    <main className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
      <h1 className="text-3xl font-semibold mb-2">{t('notFound.title')}</h1>
      <Link to="/" className="text-green-700 hover:underline">{t('notFound.backHome')}</Link>
    </main>
  );
}
