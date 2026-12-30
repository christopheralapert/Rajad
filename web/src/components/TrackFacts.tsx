import { useTranslation } from 'react-i18next';
import { estimateParts, type HikingTrackView } from '../domain/track';

export function TrackFacts({ track, map = false }: { track: HikingTrackView; map?: boolean }) {
  const { t } = useTranslation();
  let duration = track.duration?.trim();
  if (!duration && track.estimatedDurationMinutes) {
    const parts = estimateParts(track.estimatedDurationMinutes);
    const time = parts.days
      ? t('track.days', { count: parts.days })
      : [parts.hours && `${parts.hours} h`, parts.minutes && `${parts.minutes} min`].filter(Boolean).join(' ');
    duration = t('track.estimate', { time });
  }

  const facts = [
    [t('track.length'), track.length != null ? `${track.length} km` : null],
    [t('track.duration'), duration],
    [t('map.difficulty'), map && track.difficulty ? t(`difficulty.${track.difficulty}`) : null],
    [t('track.elevation'), track.elevation != null ? `${track.elevation} m` : null],
  ].filter(([, value]) => value);

  return (
    <>
      {facts.length > 0 && (
        <div className={map ? 'mt-3 grid grid-cols-2 sm:grid-cols-4 gap-3 text-sm' : 'flex flex-wrap gap-3 text-sm mb-4'}>
          {facts.map(([label, value]) => (
            <div key={label} className={map ? undefined : 'flex-auto'}>
              <div className={map ? 'text-gray-500 text-xs' : 'text-gray-500'}>{label}</div>
              <div className={map ? 'font-medium' : undefined}>{value}</div>
            </div>
          ))}
        </div>
      )}
      {track.sourceUrl && (
        <a href={track.sourceUrl} target="_blank" rel="noopener noreferrer"
          className="inline-block text-sm text-green-700 hover:underline my-2">
          {t('track.readMore')}
        </a>
      )}
    </>
  );
}
