import { useEffect, useMemo } from 'react';
import { API_BASE } from '../api/client';
import { fetchTrack } from '../api/tracks';
import { toTrackViewDetail } from '../domain/track';
import { EVENTS } from '../lib/invalidate';
import { createResource, useResource } from './resource';

export function useTrack(id: string | null, lang: 'et' | 'en') {
  const resource = useMemo(() => createResource(async () => id ? fetchTrack(id) : null), [id]);
  const { data: record, loading, ...status } = useResource(resource);

  useEffect(() => {
    function invalidate(event: Event) {
      if (id && (event as CustomEvent).detail?.id === id) resource.invalidate();
    }
    window.addEventListener(EVENTS.track, invalidate);
    return () => window.removeEventListener(EVENTS.track, invalidate);
  }, [id, resource]);

  const data = useMemo(() => record && toTrackViewDetail(record, lang, API_BASE), [record, lang]);
  return { data, loading: !!id && loading, ...status };
}
