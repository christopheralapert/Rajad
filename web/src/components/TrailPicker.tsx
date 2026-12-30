import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ChevronsUpDown } from 'lucide-react';
import type { HikingTrackView } from '../domain/track';
import { Command, CommandInput, CommandItem, CommandList } from './ui/command';
import { Popover, PopoverContent, PopoverTrigger } from './ui/popover';

interface TrailPickerProps {
  tracks: HikingTrackView[];
  value: string;
  onChange: (id: string) => void;
  filter?: boolean;
  invalid?: boolean;
  loading: boolean;
}

function trailLabel(track: HikingTrackView) {
  return [track.name, track.municipality].filter(Boolean).join(' · ');
}

export function TrailPicker({ tracks, value, onChange, filter, invalid, loading }: TrailPickerProps) {
  const { t } = useTranslation();
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const search = query.trim().toLowerCase();
  const selected = tracks.find(track => track.id === value);
  const label = selected ? trailLabel(selected) : t(filter ? 'feedback.allTrails' : 'feedback.selectTrail');
  const showAll = filter && !search;
  const matches = tracks.filter(track => trailLabel(track).toLowerCase().includes(search))
    .slice(0, showAll ? 49 : 50);

  function changeOpen(next: boolean) {
    setOpen(next);
    if (!next) setQuery('');
  }

  function select(id: string) {
    onChange(id);
    changeOpen(false);
  }

  return (
    <Popover open={open} onOpenChange={changeOpen}>
      <PopoverTrigger
        type="button"
        id={filter ? 'filterTrack' : 'track'}
        aria-label={filter ? `${t('feedback.filterByTrail')}: ${label}` : undefined}
        aria-invalid={invalid}
        aria-describedby={invalid ? 'track-error' : undefined}
        className={`flex min-h-9 w-full items-center justify-between gap-2 rounded-md border bg-input-background px-3 py-2 text-left text-sm focus-visible:ring-2 focus-visible:ring-ring aria-invalid:border-destructive ${filter ? 'sm:w-72' : ''}`}
      >
        <span className="truncate">{label}</span>
        <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
      </PopoverTrigger>
      <PopoverContent align="start" className="w-[var(--radix-popover-trigger-width)] p-0">
        <Command shouldFilter={false} label={t('feedback.search')}>
          <CommandInput value={query} onValueChange={setQuery} placeholder={t('feedback.search')} />
          <CommandList className="max-h-[min(300px,calc(var(--radix-popover-content-available-height)-3rem))]">
            {showAll && <CommandItem value="all" onSelect={select}>{t('feedback.allTrails')}</CommandItem>}
            {matches.map(track => (
              <CommandItem key={track.id} value={track.id} onSelect={select}>
                {trailLabel(track)}
              </CommandItem>
            ))}
            {!matches.length && (
              <div role="status" className="p-3 text-sm">{t(loading ? 'app.loading' : 'feedback.noMatches')}</div>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
