import { apiGet } from './client';

import type { TrackRecord, TrackRecordDetail } from '../domain/track';
export type { Difficulty, Steepness, Environment, TrackRecord, TrackRecordDetail } from '../domain/track';

export async function fetchTracks(): Promise<TrackRecord[]> {
  return apiGet<TrackRecord[]>('/api/tracks');
}

export async function fetchTrack(id: string): Promise<TrackRecordDetail> {
  return apiGet<TrackRecordDetail>(`/api/tracks/${encodeURIComponent(id)}`);
}
