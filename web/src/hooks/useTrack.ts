import { API_BASE } from '../api/client';
import { useEffect, useState } from 'react';
import { fetchTrack } from '../api/tracks';
import { toTrackViewDetail, type HikingTrackView } from '../domain/track';
import { EVENTS } from '../lib/invalidate';

export function useTrack(id: string | null, lang: 'et' | 'en') {
  const [result, setResult] = useState<{
    id: string;
    data: HikingTrackView | null;
    error: string | null;
  } | null>(null);

  useEffect(() => {
    let cancelled = false;

    async function run() {
      setResult(null);
      if (!id) return;

      try {
        const record = await fetchTrack(id);
        if (cancelled) return;
        setResult({ id, data: toTrackViewDetail(record, lang, API_BASE), error: null });
      } catch (e: any) {
        if (cancelled) return;
        setResult({ id, data: null, error: e?.message ?? 'Failed to load track' });
      }
    }

    const onInvalidate = (ev: Event) => {
      const detail = (ev as CustomEvent<any>).detail;
      if (!id) return;
      if (detail?.id === id) run();
    };

    window.addEventListener(EVENTS.track, onInvalidate as any);
    run();

    return () => {
      cancelled = true;
      window.removeEventListener(EVENTS.track, onInvalidate as any);
    };
  }, [id, lang]);

  return result?.id === id
    ? { data: result.data, error: result.error, loading: false }
    : { data: null, error: null, loading: !!id };
}
