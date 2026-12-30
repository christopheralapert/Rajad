import type { HikingTrackView } from '../domain/track';

const sorts = ['name-asc', 'name-desc', 'length-asc', 'length-desc', 'county-asc'] as const;
export type TrackSortOption = typeof sorts[number];
export const fields = ['county', 'municipality', 'difficulty', 'environment'] as const;
type Field = typeof fields[number];
export const PAGE_SIZE = 24;
export const SLIDER_END = 50.5;

export interface FilterState extends Record<Field, string> {
  q: string;
  min: number;
  max: number;
  sort: TrackSortOption;
  visible: number;
}

export const defaults: FilterState = {
  county: '', municipality: '', difficulty: '', environment: '',
  q: '', min: 0, max: Infinity, sort: 'name-asc', visible: PAGE_SIZE,
};

export function parseFilters(params: URLSearchParams): FilterState {
  function distance(key: 'min' | 'max') {
    const raw = params.get(key)?.trim();
    const value = Number(raw);
    return raw && value >= 0 && value <= 50 && Number.isInteger(value * 2)
      ? value : defaults[key];
  }
  const min = distance('min');
  const max = distance('max');
  const visible = Number(params.get('visible'));
  const state = {
    ...defaults, q: params.get('q') ?? '', min, max: max >= min ? max : Infinity,
    sort: sorts.find(sort => sort === params.get('sort')) ?? defaults.sort,
    visible: Number.isSafeInteger(visible) && visible >= PAGE_SIZE ? visible : PAGE_SIZE,
  };
  for (const field of fields) state[field] = params.get(field)?.trim() ?? '';
  return state;
}

export function serializeFilters(state: FilterState): URLSearchParams {
  const params = new URLSearchParams();
  for (const key of Object.keys(defaults) as (keyof FilterState)[]) {
    if (state[key] !== defaults[key]) params.set(key, String(state[key]));
  }
  return params;
}

function counties(track: HikingTrackView) {
  return (track.counties?.length ? track.counties : [track.county]).map(name => name.trim());
}

export function filterOptions(tracks: HikingTrackView[], county: string, lang: 'et' | 'en') {
  function distinct(values: string[]) {
    return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, lang));
  }
  const countyNames = distinct(tracks.flatMap(counties));
  const local = countyNames.includes(county) ? tracks.filter(t => counties(t).includes(county)) : tracks;
  return {
    county: countyNames,
    municipality: distinct(local.map(t => t.municipality.trim())),
    difficulty: distinct(tracks.map(t => t.difficulty ?? '')),
    environment: distinct(tracks.map(t => t.environment ?? '')),
  };
}

export function filterTracks(
  tracks: HikingTrackView[],
  searchQuery: string,
  lengthRange: [number, number],
  filters: Partial<Record<Field, string>> = {}
): HikingTrackView[] {
  const query = searchQuery.trim().toLowerCase();

  return tracks.filter((track) => {
    if (filters.county && !counties(track).includes(filters.county)) return false;
    if (filters.municipality && track.municipality.trim() !== filters.municipality) return false;
    if (filters.difficulty && track.difficulty !== filters.difficulty) return false;
    if (filters.environment && track.environment !== filters.environment) return false;

    if (query) {
      const searchableText = [track.name, track.location, track.county, ...(track.counties ?? []), track.description]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();

      if (!searchableText.includes(query)) return false;
    }

    const [min, max] = lengthRange;
    if (min === 0 && max === Infinity) return true;
    return track.length != null && track.length >= min && track.length <= max;
  });
}

export function sortTracks(
  tracks: HikingTrackView[],
  sortBy: TrackSortOption,
  lang: 'et' | 'en' = 'et'
): HikingTrackView[] {
  return [...tracks].sort((a, b) => {
    if (sortBy === 'name-asc') return a.name.localeCompare(b.name, lang);
    if (sortBy === 'name-desc') return b.name.localeCompare(a.name, lang);
    if (sortBy === 'length-asc') return (a.length ?? 999999) - (b.length ?? 999999);
    if (sortBy === 'length-desc') return (b.length ?? 0) - (a.length ?? 0);
    if (sortBy === 'county-asc') {
      const countyA = a.county || '';
      const countyB = b.county || '';
      const countyCompare = countyA.localeCompare(countyB, lang);
      if (countyCompare !== 0) return countyCompare;
      return a.name.localeCompare(b.name, lang);
    }
    return 0;
  });
}

export function filterAndSortTracks(
  tracks: HikingTrackView[],
  searchQuery: string,
  lengthRange: [number, number],
  sortBy: TrackSortOption,
  lang: 'et' | 'en' = 'et',
  filters: Partial<Record<Field, string>> = {}
): HikingTrackView[] {
  return sortTracks(filterTracks(tracks, searchQuery, lengthRange, filters), sortBy, lang);
}
