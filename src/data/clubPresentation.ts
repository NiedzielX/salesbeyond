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
    name: 'Enea Stadion',
    locationLabel: 'Poznań · demo',
    colors: {
      primary: '#2363db',
      primaryContrast: '#ffffff',
      seat: '#2363b3',
      selected: '#c27b12',
      surface: '#ffffff',
      focus: '#111827',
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

/** Native seat numbers must remain legible on either club's seat colour. */
export function seatLabelColor(colors:ClubPresentationColors):'#000000'|'#ffffff'{
 const channels=colors.seat.slice(1).match(/.{2}/g)!.map(value=>parseInt(value,16)/255);
 const linear=channels.map(value=>value<=.04045?value/12.92:((value+.055)/1.055)**2.4);
 const luminance=.2126*linear[0]+.7152*linear[1]+.0722*linear[2];
 return (luminance+.05)/.05>=4.5?'#000000':'#ffffff';
}
