export type ClubPresentationId = 'poznan-demo' | 'club-demo';
export type ClubPresentationColors = Readonly<{
  primary: string;
  primaryContrast: string;
  seat: string;
  selected: string;
  surface: string;
  focus: string;
}>;

export type ClubPresentation = Readonly<{
  id: ClubPresentationId;
  name: string;
  locationLabel: string;
  colors: ClubPresentationColors;
}>;

export const clubPresentationIds: readonly ClubPresentationId[] = ['poznan-demo', 'club-demo'];

const presentations: Readonly<Record<ClubPresentationId, ClubPresentation>> = {
  'poznan-demo': {
    id: 'poznan-demo',
    name: 'Scenariusz stadionu w Poznaniu',
    locationLabel: 'Poznań · demo',
    colors: {
      primary: '#102f50',
      primaryContrast: '#ffffff',
      seat: '#66809a',
      selected: '#c27b12',
      surface: '#ffffff',
      focus: '#9466c8',
    },
  },
  'club-demo': {
    id: 'club-demo',
    name: 'Scenariusz neutralny',
    locationLabel: 'Lokalizacja demonstracyjna',
    colors: {
      primary: '#0d2b29',
      primaryContrast: '#ffffff',
      seat: '#70827f',
      selected: '#bd7430',
      surface: '#ffffff',
      focus: '#9466c8',
    },
  },
};

export function resolveClubPresentation(value: unknown): ClubPresentation {
  return value === 'club-demo' ? presentations['club-demo'] : presentations['poznan-demo'];
}
