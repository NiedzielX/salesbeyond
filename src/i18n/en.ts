import type pl from './pl.ts';

type TranslationKey = keyof typeof pl;
const en: Record<TranslationKey, string> = {
  homeLabel: 'SalesBeyond — home',
  footballClubs: 'FOR FOOTBALL CLUBS',
  aboutProject: 'About the project',
  interactiveDemo: 'INTERACTIVE DEMO',
  firstScenario: 'FIRST SCENARIO',
  titleFirst: 'Your seat.',
  titleSecond: 'Your perspective.',
  introFirst: 'Feel the atmosphere before you enter the stands.',
  introSecond: 'Explore the stadium and see the view from your seat.',
  fanExperience: 'FAN EXPERIENCE CONCEPT',
  stadiumWord: 'STADIUM',
  languageLabel: 'Language',
  'filters.ariaLabel': 'Seat search filters',
  'filters.heading': 'Find your seat',
  'filters.scopeLive': '{scope} · prices and availability from the demo service',
  'filters.scopeCatalog': '{scope} · prices and availability from the demo catalogue',
  'filters.pricePerPerson': 'Price per person',
  'filters.anyPrice': 'Any price',
  'filters.upTo': 'Up to {amount}',
  'filters.availableOnly': 'Available seats only',
  'filters.accessibleOnly': 'Accessible seats',
  'filters.avoidSinglesTitle': 'Preference for new additions to your selection; removing seats remains available.',
  'filters.avoidSingles': 'Avoid leaving single seats',
  'filters.matchingDescription': 'matching out of {total} seats',
  'filters.reset': 'Clear',
  'filters.resetAria': 'Clear price and availability filters',
  'share.copy': 'Copy link to seat',
  'share.copied': 'Link copied. The recipient will see this seat.',
  'share.manual': 'Copy the link manually',
};

export default en;
