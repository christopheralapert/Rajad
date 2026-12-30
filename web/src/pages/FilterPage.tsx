import { LoadStatus } from '../components/LoadStatus';
import { useEffect, useMemo, useState } from 'react';
import { TrackCard } from '../components/TrackCard';
import { Search, SlidersHorizontal } from 'lucide-react';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Slider } from '../components/ui/slider';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '../components/ui/select';
import { useSearchParams } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { useTracks } from '../hooks/useTracks';
import {
  defaults, fields, filterAndSortTracks, filterOptions, PAGE_SIZE, parseFilters,
  serializeFilters, SLIDER_END, type FilterState, type TrackSortOption,
} from './filterUtils';

export function FilterPage() {
  const { i18n, t } = useTranslation();
  const lang = i18n.language?.startsWith('en') ? 'en' : 'et';
  const { data: tracks, loading, error, reload } = useTracks(lang);

  const [params, setParams] = useSearchParams();
  const parsed = useMemo(() => parseFilters(params), [params]);
  const options = useMemo(() => filterOptions(tracks, parsed.county, lang), [tracks, parsed.county, lang]);
  const hasLength = tracks.some(track => Number.isFinite(track.length));
  const filters = useMemo(() => {
    if (loading || error) return parsed;
    const valid = { ...parsed };
    for (const field of fields) {
      if (!options[field].includes(valid[field])) valid[field] = '';
    }
    if (!hasLength) return { ...valid, min: 0, max: Infinity };
    return valid;
  }, [parsed, options, hasLength, loading, error]);

  const [draft, setDraft] = useState(filters.q);
  useEffect(() => setDraft(filters.q), [filters.q]);
  useEffect(() => {
    if (draft === filters.q) return;
    const timer = window.setTimeout(() => {
      setParams(serializeFilters({ ...filters, q: draft, visible: PAGE_SIZE }), { replace: true });
    }, 250);
    return () => window.clearTimeout(timer);
  }, [draft, filters, setParams]);

  function update(changes: Partial<FilterState>) {
    setParams(serializeFilters({ ...filters, q: draft, visible: PAGE_SIZE, ...changes }), { replace: true });
  }

  function clearFilters() {
    setDraft('');
    update(defaults);
  }

  const filteredTracks = useMemo(() => filterAndSortTracks(
    tracks, filters.q, [filters.min, filters.max], filters.sort, lang, filters
  ), [tracks, filters, lang]);
  const visibleTracks = filteredTracks.slice(0, filters.visible);
  const upperLabel = filters.max === Infinity ? '50+ km' : `${filters.max} km`;
  const activeFiltersCount = Number(!!draft) + Number(filters.min !== 0 || filters.max !== Infinity)
    + fields.filter(field => filters[field]).length;
  const resultsLabel = filteredTracks.length === 1
    ? t('filter.resultsFoundOne', { count: filteredTracks.length })
    : t('filter.resultsFound', { count: filteredTracks.length });

  return (
    <div className="min-h-screen bg-gray-50">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
        <div className="mb-8">
          <h1 className="text-3xl font-bold mb-2">{t('filter.title')}</h1>
          <p className="text-gray-600">{t('filter.subtitle')}</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-4 gap-6">
          {/* Filters */}
          <div className="lg:col-span-1">
            <div className="bg-white rounded-lg border p-6 sticky top-20">
              <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-2">
                  <SlidersHorizontal className="size-5 text-gray-600" />
                  <h2 className="font-semibold">{t('filter.filters')}</h2>
                </div>
                {activeFiltersCount > 0 && (
                  <button onClick={clearFilters} className="text-sm text-green-600 hover:text-green-700">
                    {t('filter.clear')} ({activeFiltersCount})
                  </button>
                )}
              </div>

              {/* Search */}
              <div className="mb-6">
                <Label className="mb-2">{t('filter.search')}</Label>
                <div className="relative">
                  <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-gray-400" />
                  <Input
                    type="text"
                    placeholder={t('filter.searchPlaceholder')}
                    aria-label={t('filter.search')}
                    value={draft}
                    onChange={(e) => setDraft(e.target.value)}
                    className="pl-10"
                  />
                </div>
              </div>

              {fields.map(field => options[field].length > 0 && (
                <div key={field} className="mb-6">
                  <Label htmlFor={field} className="mb-2">{t(`filter.${field}`)}</Label>
                  <Select
                    value={filters[field] || '*'}
                    onValueChange={value => update({
                      ...(field === 'county' ? { municipality: '' } : {}),
                      [field]: value === '*' ? '' : value,
                    })}
                  >
                    <SelectTrigger id={field} className="w-full">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="*">{t('filter.all')}</SelectItem>
                      {options[field].map(value => (
                        <SelectItem key={value} value={value}>
                          {field === 'difficulty' || field === 'environment' ? t(`${field}.${value}`) : options.labels[field].get(value) || value}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
              ))}

              {hasLength && (
                <div className="mb-6">
                  <Label className="mb-2">
                    {t('filter.trailLength')}: {filters.min} – {upperLabel}
                  </Label>
                  <Slider
                    min={0}
                    max={SLIDER_END}
                    step={0.5}
                    value={[filters.min, Math.min(filters.max, SLIDER_END)]}
                    thumbLabels={[t('filter.minLength'), t('filter.maxLength')]}
                    thumbValueTexts={[`${filters.min} km`, filters.max === Infinity ? t('filter.unlimited') : upperLabel]}
                    onValueChange={([min, max]) => update({ min: Math.min(min, 50), max: max === SLIDER_END ? Infinity : max })}
                    className="mt-2"
                  />
                </div>
              )}
            </div>
          </div>

          {/* Results */}
          <div className="lg:col-span-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 mb-6">
              <div className="text-gray-600 text-sm">
                <LoadStatus loading={loading} error={error} reload={reload} initial={!tracks.length} />
                {!loading && !error && resultsLabel}
              </div>

              <Select value={filters.sort} onValueChange={sort => update({ sort: sort as TrackSortOption })}>
                <SelectTrigger aria-label={t('filter.sortBy')} className="w-56">
                  <SelectValue placeholder={t('filter.sortBy')} />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="name-asc">{t('filter.sort_name_asc')}</SelectItem>
                  <SelectItem value="name-desc">{t('filter.sort_name_desc')}</SelectItem>
                  <SelectItem value="length-asc">{t('filter.sort_length_asc')}</SelectItem>
                  <SelectItem value="length-desc">{t('filter.sort_length_desc')}</SelectItem>
                  <SelectItem value="county-asc">{t('filter.sort_county_asc')}</SelectItem>
                </SelectContent>
              </Select>
            </div>

            {!filteredTracks.length && !loading && !error ? (
              <div className="bg-white rounded-lg border p-12 text-center">
                <p className="text-gray-600 mb-4">{t('filter.noResults')}</p>
                <button
                  onClick={clearFilters}
                  className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
                >
                  {t('filter.clearFilters')}
                </button>
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {visibleTracks.map((track) => (
                  <TrackCard key={track.id} track={track} showViewOnMap />
                ))}
              </div>
            )}
            {visibleTracks.length < filteredTracks.length && (
              <div className="mt-6 text-center">
                <button
                  className="px-4 py-2 bg-green-600 text-white rounded-lg hover:bg-green-700"
                  onClick={() => update({ visible: filters.visible + PAGE_SIZE })}
                >
                  {t('filter.showMore')} ({visibleTracks.length} / {filteredTracks.length})
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
