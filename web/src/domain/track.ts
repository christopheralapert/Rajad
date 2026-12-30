import { joinApiUrl } from '../lib/apiUrl';

export type Difficulty = 'Easy' | 'Moderate' | 'Hard';
export type Steepness = 'Flat' | 'Gentle' | 'Moderate' | 'Steep';
export type Environment = 'Forest' | 'Coastal' | 'Bog' | 'Mixed' | 'Urban';

export interface TrackRecord {
  id: string;
  source: string;
  source_id: string | null;
  name_et: string;
  name_en: string;
  counties_et?: string[];
  counties_en?: string[];
  source_url?: string | null;
  segment_count?: number;
  county_et: string | null;
  county_en: string | null;
  municipality_et: string | null;
  municipality_en: string | null;
  location_et: string | null;
  location_en: string | null;
  description_et: string | null;
  description_en: string | null;
  length_km: number | null;
  duration: string | null;
  difficulty: Difficulty | null;
  steepness: Steepness | null;
  environment: Environment | null;
  image_url: string | null;
  elevation_m: number | null;
  highlights_et: string[] | null;
  highlights_en: string[] | null;
  start_lat: number | null;
  start_lng: number | null;
  featured: boolean;
  avg_rating: number | null;
  review_count: number;
  cover_image_url: string | null;
}

export interface TrackRecordDetail extends TrackRecord {
  geometry_geojson: any | null;
}

export interface HikingTrackView {
  id: string;
  name: string;
  county: string;
  counties?: string[];
  countyKeys?: string[];
  municipalityKey?: string;
  sourceUrl?: string | null;
  segmentCount?: number;
  estimatedDurationMinutes?: number | null;
  municipality: string;
  location: string;
  length: number | null;
  duration: string | null;
  difficulty: TrackRecord['difficulty'];
  steepness: TrackRecord['steepness'];
  environment: TrackRecord['environment'];
  description: string;
  image: string | null;
  coordinates: [number, number] | null;
  elevation: number | null;
  highlights: string[];
  featured?: boolean;
  avgRating: number | null;
  reviewCount: number;
  geometry?: any | null;
}

export function toTrackView(record: TrackRecord, lang: 'et' | 'en', apiBase = ''): HikingTrackView {
  const isEn = lang === 'en';
  const name = isEn ? record.name_en : record.name_et;
  const county = (isEn ? record.county_en : null) ?? record.county_et ?? '';
  const countyKeys = record.counties_et?.length
    ? record.counties_et
    : record.county_et ? [record.county_et] : [];
  const municipality = (isEn ? record.municipality_en : null) ?? record.municipality_et ?? '';
  const location = (isEn ? record.location_en : record.location_et) ?? '';
  const description = (isEn ? record.description_en : record.description_et) ?? '';
  const highlights = (isEn ? record.highlights_en : record.highlights_et) ?? [];

  const coordinates = record.start_lat != null && record.start_lng != null
    ? ([record.start_lat, record.start_lng] as [number, number])
    : null;

  return {
    id: record.id,
    name,
    county,
    countyKeys,
    counties: isEn && record.counties_en?.length
      ? record.counties_en
      : countyKeys.map(key => key === record.county_et ? county : key),
    municipalityKey: record.municipality_et ?? municipality,
    sourceUrl: record.source_url ?? null,
    segmentCount: record.segment_count ?? 1,
    estimatedDurationMinutes: estimatedDurationMinutes(record.length_km, record.duration),
    municipality,
    location,
    length: record.length_km,
    duration: record.duration,
    difficulty: record.difficulty,
    steepness: record.steepness,
    environment: record.environment,
    description,
    image: record.image_url ? joinApiUrl(apiBase, record.image_url) : null,
    coordinates,
    elevation: record.elevation_m,
    highlights,
    featured: record.featured,
    avgRating: record.avg_rating,
    reviewCount: record.review_count ?? 0,
  };
}

export function toTrackViewDetail(record: TrackRecordDetail, lang: 'et' | 'en', apiBase = ''): HikingTrackView {
  const base = toTrackView(record, lang, apiBase);
  return { ...base, geometry: record.geometry_geojson };
}

export function estimatedDurationMinutes(lengthKm: number | null, duration?: string | null) {
  if (duration?.trim() || lengthKm == null || lengthKm <= 0 || !Number.isFinite(lengthKm)) return null;
  return Math.max(1, Math.round(lengthKm * 60 / 4));
}

export function estimateParts(minutes: number) {
  if (minutes > 24 * 60) return { days: Math.ceil(minutes / (20 * 60 / 4)) };
  return { hours: Math.floor(minutes / 60), minutes: minutes % 60 };
}

type Candidate = Pick<HikingTrackView, 'id' | 'county' | 'counties' | 'featured' | 'avgRating' | 'length' | 'sourceUrl'>;

export function selectFeaturedTracks<T extends Candidate>(tracks: readonly T[]): T[] {
  const ranked = [...tracks].sort((a, b) =>
    (b.avgRating ?? 0) - (a.avgRating ?? 0) || a.id.localeCompare(b.id, 'en')
  );
  const featured = ranked.filter(track => track.featured);
  const best = ranked.find(track => !track.featured && track.avgRating != null);
  const dayHikes = ranked.filter(track =>
    track.sourceUrl && track.length != null && track.length >= 3 && track.length <= 15
  );
  const candidates = [...new Set([...featured, ...(best ? [best] : []), ...dayHikes, ...ranked])];
  const selected: T[] = [];
  const used = new Set<string>();
  for (const track of candidates) {
    const counties = track.counties?.length ? track.counties : [track.county];
    if (counties.some(county => used.has(county))) continue;
    selected.push(track);
    counties.forEach(county => used.add(county));
    if (selected.length === 3) return selected;
  }
  // Fill the grid even when fewer than three counties are available.
  return [...new Set([...selected, ...candidates])].slice(0, 3);
}
