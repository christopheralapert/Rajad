import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';

function Loading({ initial }: { initial: boolean }) {
  const { t } = useTranslation();
  const [slow, setSlow] = useState(false);
  useEffect(() => {
    if (!initial) return;
    const timer = window.setTimeout(() => setSlow(true), 5000);
    return () => window.clearTimeout(timer);
  }, [initial]);

  return (
    <div role="status" className="py-2 text-sm text-gray-600">
      {t('app.loading')}
      {initial && slow && <p>{t('app.waking')}</p>}
    </div>
  );
}

type Props = {
  loading: boolean;
  error: boolean;
  reload: () => void;
  initial?: boolean;
  message?: string;
};

export function LoadStatus({ loading, error, reload, initial = true, message }: Props) {
  const { t } = useTranslation();
  if (!error) return loading ? <Loading initial={initial} /> : null;
  return (
    <div role="alert" className="p-3 bg-red-50 text-red-700 rounded-lg text-sm">
      {message ?? t('app.error')}{' '}
      <button type="button" className="underline font-medium" onClick={reload}>{t('app.retry')}</button>
    </div>
  );
}
