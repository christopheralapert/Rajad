import { useMemo } from 'react';
import { API_BASE } from '../api/client';
import { fetchTracks } from '../api/tracks';
import { toTrackView } from '../domain/track';
import { EVENTS } from '../lib/invalidate';
import { createResource, useResource } from './resource';

const tracks = createResource(fetchTracks);
window.addEventListener(EVENTS.tracks, tracks.invalidate);

export function useTracks(lang: 'et' | 'en') {
  const { data: rows, ...status } = useResource(tracks);
  const data = useMemo(() => rows?.map(row => toTrackView(row, lang, API_BASE)) ?? [], [rows, lang]);
  return { data, ...status };
}
