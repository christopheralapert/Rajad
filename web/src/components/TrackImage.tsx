import { useState } from 'react';
import { resolveApiUrl } from '../api/client';
import type { HikingTrackView } from '../domain/track';

export function TrackImage({ track }: { track: HikingTrackView }) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const preview = resolveApiUrl(`/api/tracks/${encodeURIComponent(track.id)}/preview.svg`);
  const src = track.image && track.image !== failedUrl ? track.image : preview;

  return (
    <img
      key={src}
      src={src}
      alt={track.name}
      className={src === preview ? 'w-full h-full object-contain bg-[#f3f4f6]' : 'w-full h-full object-cover'}
      onError={src === preview ? undefined : () => setFailedUrl(src)}
    />
  );
}
