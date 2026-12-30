import type { ReviewRecord } from '../api/reviews';

export const reviewOptions = {
  terrain_type: ['Forest', 'Coastal', 'Bog', 'Mixed', 'Urban', 'Mountain'],
  trail_surface: ['Paved', 'Gravel', 'Dirt', 'Rocky', 'Boardwalk', 'Mixed'],
  accessibility: ['Easy', 'Moderate', 'Difficult', 'Very Difficult'],
  best_season: ['Spring', 'Summer', 'Autumn', 'Winter', 'Year-round'],
} as const satisfies { [K in keyof ReviewRecord]?: readonly ReviewRecord[K][] };

export type ReviewField = keyof typeof reviewOptions;
export const reviewFields = Object.keys(reviewOptions) as ReviewField[];
