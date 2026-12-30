import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  defaults, filterAndSortTracks, filterOptions, filterTracks, parseFilters, serializeFilters, sortTracks,
} from '../pages/filterUtils';
import type { HikingTrackView } from '../domain/track';

function makeTrack(overrides: Partial<HikingTrackView>): HikingTrackView {
  return {
    id: overrides.id ?? 'track',
    name: overrides.name ?? 'Rada',
    county: overrides.county ?? 'Tartu maakond',
    municipality: overrides.municipality ?? '',
    location: overrides.location ?? '',
    length: overrides.length ?? 5,
    duration: overrides.duration ?? '1 h',
    difficulty: overrides.difficulty ?? 'Easy',
    steepness: overrides.steepness ?? 'Gentle',
    environment: overrides.environment ?? 'Forest',
    description: overrides.description ?? '',
    image: overrides.image ?? null,
    coordinates: overrides.coordinates ?? null,
    elevation: overrides.elevation ?? null,
    highlights: overrides.highlights ?? [],
    featured: overrides.featured ?? false,
    avgRating: overrides.avgRating ?? null,
    reviewCount: overrides.reviewCount ?? 0,
  };
}

const tracks = [
  makeTrack({ id: '1', name: 'Taevaskoja matkarada', county: 'Põlva maakond', location: 'Taevaskoja', length: 3.8, description: 'Liivakivipaljandid ja jõgi' }),
  makeTrack({ id: '2', name: 'Viru raba õpperada', county: 'Harju maakond', location: 'Lahemaa', length: 6, description: 'Raba ja laudtee' }),
  makeTrack({ id: '3', name: 'Oandu-Ikla matkatee', county: 'Lääne-Viru maakond', location: 'Oandu', length: 370, description: 'Pikk matkatee' }),
];

describe('filterTracks', () => {
  it('leiab raja nime järgi sõltumata suur- ja väiketähtedest', () => {
    const result = filterTracks(tracks, 'raba', [0, 400]);

    assert.deepEqual(result.map((track) => track.id), ['2']);
  });

  it('leiab raja maakonna või kirjelduse järgi', () => {
    const result = filterTracks(tracks, 'liivakivi', [0, 400]);

    assert.deepEqual(result.map((track) => track.id), ['1']);
  });

  it('filtreerib rajad pikkuse vahemiku järgi', () => {
    const result = filterTracks(tracks, '', [4, 10]);

    assert.deepEqual(result.map((track) => track.id), ['2']);
  });
});

describe('filter page', () => {
  it('matches the single county when counties is absent', () => {
    assert.deepEqual(filterTracks(tracks, '', [0, Infinity], { county: tracks[1].county }), [tracks[1]]);
  });

  it('matches any county on a route and scopes municipality choices to matching tracks', () => {
    const county = tracks[1].county;
    const route = { ...tracks[2], counties: [tracks[2].county, county], municipality: 'A' };
    const rows = [route, { ...tracks[0], municipality: 'B' }];
    assert.deepEqual(filterOptions(rows, county, 'et').municipality, ['A']);
    assert.deepEqual(filterTracks(rows, '', [0, Infinity], { county, municipality: 'A' }), [route]);
    assert.deepEqual(filterTracks(rows, '', [0, Infinity], { county, municipality: 'B' }), []);
  });

  it('combines difficulty and environment and skips empty options', () => {
    const rows = [tracks[0], { ...tracks[1], difficulty: null }, { ...tracks[2], environment: null }];
    assert.deepEqual(filterOptions(rows, '', 'en').difficulty, ['Easy']);
    assert.deepEqual(filterOptions(rows, '', 'en').municipality, []);
    assert.deepEqual(filterTracks(rows, '', [0, Infinity], { difficulty: 'Easy', environment: 'Forest' }), [tracks[0]]);
  });

  it('keeps unknown and long lengths by default and supports an open upper bound', () => {
    const rows = [...tracks, { ...tracks[0], length: null }, { ...tracks[1], length: 501 }];
    const { min, max } = parseFilters(new URLSearchParams());
    assert.deepEqual(filterTracks(rows, '', [min, max]), rows);
    assert.deepEqual(filterTracks(rows, '', [50, max]), [rows[2], rows[4]]);
    assert.deepEqual(filterTracks(rows, '', [0, 50]), tracks.slice(0, 2));
  });

  it('round trips the URL including accented names, sort and visible count', () => {
    const state = {
      q: 'jõgi & mets', county: tracks[0].county, municipality: 'A', difficulty: 'Easy',
      environment: 'Forest', min: 2.5, max: 50, sort: 'length-desc' as const, visible: 48,
    };
    assert.deepEqual(parseFilters(new URLSearchParams(serializeFilters(state).toString())), state);
    assert.equal(serializeFilters(defaults).toString(), '');
    assert.deepEqual(parseFilters(new URLSearchParams('min=-1&max=bad&sort=x&visible=0')), defaults);
  });
});

describe('sortTracks', () => {
  it('sordib rajad pikkuse järgi kasvavalt', () => {
    const result = sortTracks(tracks, 'length-asc');

    assert.deepEqual(result.map((track) => track.id), ['1', '2', '3']);
  });

  it('sordib rajad pikkuse järgi kahanevalt', () => {
    const result = sortTracks(tracks, 'length-desc');

    assert.deepEqual(result.map((track) => track.id), ['3', '2', '1']);
  });

  it('ei muuda algset massiivi sortimise käigus', () => {
    const originalOrder = tracks.map((track) => track.id);

    sortTracks(tracks, 'length-desc');

    assert.deepEqual(tracks.map((track) => track.id), originalOrder);
  });
});

describe('filterAndSortTracks', () => {
  it('kombineerib otsingu, pikkusefiltri ja sortimise', () => {
    const result = filterAndSortTracks(tracks, 'rada', [0, 10], 'length-desc');

    assert.deepEqual(result.map((track) => track.id), ['2', '1']);
  });
});
