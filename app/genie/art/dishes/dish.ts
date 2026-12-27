import type { ReactNode } from 'react';

/** The colour of the tile behind the dish, for the light and the dark page. */
export const TINTS = {
  turmeric: 'light-dark(#ffe9a8, #4b3517)',
  sand: 'light-dark(#f4e6cb, #43302f)',
  leaf: 'light-dark(#dfeec6, #2a4330)',
  chilli: 'light-dark(#ffdccb, #502522)',
  brinjal: 'light-dark(#eedcf0, #432753)',
  sky: 'light-dark(#d8ebec, #21404a)',
} as const;

export type Dish = { tint: keyof typeof TINTS; art: () => ReactNode };
export type Dishes = Record<string, Dish>;
