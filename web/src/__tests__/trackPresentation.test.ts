import { it } from 'node:test';
import assert from 'node:assert/strict';
import { estimatedDurationMinutes, estimateParts, selectFeaturedTracks } from '../domain/track';

it('estimates at 4 km/h only for positive lengths without a duration', () => {
  assert.equal(estimatedDurationMinutes(5, ' '), 75);
  assert.deepEqual(estimateParts(75), { hours: 1, minutes: 15 });
  assert.equal(estimatedDurationMinutes(5, '2 h'), null);
  for (const length of [null, 0, -1, NaN]) assert.equal(estimatedDurationMinutes(length), null);
});

it('switches to whole walking days at 20 km/day only above 24 hours', () => {
  assert.deepEqual(estimateParts(1440), { hours: 24, minutes: 0 });
  assert.deepEqual(estimateParts(1441), { days: 5 });
  assert.deepEqual(estimateParts(estimatedDurationMinutes(101)!), { days: 6 });
});

const candidate = (id: string, county = id, length = 5) => ({
  id, county, length, sourceUrl: 'https://example.org', avgRating: null as number | null,
});

it('prioritizes featured records and the best rating, respecting every county on a route', () => {
  const featured = { ...candidate('f'), featured: true };
  const best = { ...candidate('z', 'z', 40), avgRating: 5, counties: ['z', 'a'] };
  const other = candidate('b');
  const input = [candidate('a'), other, best, featured];
  assert.deepEqual(selectFeaturedTracks(input), [featured, best, other]);
  assert.deepEqual(selectFeaturedTracks([...input].reverse()), [featured, best, other]);
});

it('prefers linked 3–15 km hikes after the top rating and fills sparse grids', () => {
  const best = { ...candidate('z'), avgRating: 5 };
  const short = candidate('c', 'c', 3);
  const long = candidate('d', 'd', 15);
  assert.deepEqual(selectFeaturedTracks([
    candidate('a', 'a', 2), { ...candidate('b'), sourceUrl: null }, long, short, best,
  ]), [best, short, long]);
  const sparse = ['a', 'b', 'c'].map(id => candidate(id, 'a'));
  assert.deepEqual(selectFeaturedTracks(sparse), sparse);
});
