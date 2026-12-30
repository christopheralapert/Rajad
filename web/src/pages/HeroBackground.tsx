import { useCallback, useState } from 'react';

const className = 'absolute inset-0 w-full h-full object-cover object-[50%_30%]';

export function HeroBackground({ base, reducedMotion }: { base: string; reducedMotion: boolean }) {
  const poster = `${base}images/hero.jpg`;
  const [failed, setFailed] = useState(false);
  const play = useCallback((video: HTMLVideoElement | null) => {
    if (!video) return;
    video.muted = true;
    video.play().catch(() => setFailed(true));
  }, []);

  if (reducedMotion || failed) return <img className={className} src={poster} alt="" />;

  return (
    <video
      ref={play}
      className={className}
      src={`${base}media/hero.mp4`}
      poster={poster}
      autoPlay muted loop playsInline
      preload="metadata"
      aria-hidden="true"
      tabIndex={-1}
      onError={() => setFailed(true)}
    />
  );
}
