// Szenenkarten – handgepflegt, thematisch aus echten Stücken (2016–2026).
// Pro Partie: 8 zufällige (seeded) + fixes Finale als Szene 9.

import type { SceneCard } from '../engine/cards';

export const SCENE_POOL: SceneCard[] = [
  { id: 'blackswan-enterkommando', play: 'Die Geschichte der Black Swan', year: 2016, title: 'Enterkommando', stat: 'bp', twist: 'kein' },
  { id: 'kloster-beichte', play: 'Verrat im Kloster', year: 2017, title: 'Nächtliche Beichte', stat: 'ch', twist: 'openAir' },
  { id: 'bluttribut-ritual', play: 'Bluttribut', year: 2018, title: 'Das Ritual', stat: 'bp', twist: 'openAir' },
  { id: 'dystopia-systemausfall', play: 'Dystopia', year: 2019, title: 'Systemausfall', stat: 'im', twist: 'technikpanne' },
  { id: 'kristall-audienz', play: 'Der Kristall der Träume', year: 2020, title: 'Audienz bei der Kaiserin', stat: 'ch', twist: 'premiere' },
  { id: 'maleficarum-verhoer', play: 'Malleus Maleficarum', year: 2021, title: 'Das Verhör', stat: 'ch', twist: 'stromausfall' },
  { id: 'goldfieber-saloon', play: 'Goldfieber', year: 2022, title: 'Saloon-Schlägerei', stat: 'im', twist: 'publikumsliebling' },
  { id: 'freiheit-meuterei', play: 'Traum von Freiheit', year: 2023, title: 'Meuterei an Deck', stat: 'bp', twist: 'lampenfieber' },
  { id: 'sagenhaft-erzaehlabend', play: 'Sagenhaft', year: 2023, title: 'Der Erzählabend', stat: 'ch', twist: 'kein' },
  { id: 'nexus-ki', play: 'Nexus', year: 2024, title: 'KI außer Kontrolle', stat: 'im', twist: 'technikpanne' },
  { id: 'hell-seelengericht', play: 'Eine höllische Herausforderung', year: 2024, title: 'Seelengericht', stat: 'ch', twist: 'lampenfieber' },
  { id: 'anno-ritterschlag', play: 'Anno 1146', year: 2025, title: 'Ritterschlag', stat: 'bp', twist: 'premiere' },
  { id: 'schicksal-moiren', play: 'Schicksalsfäden', year: 2025, title: 'Die drei Moiren', stat: 'im', twist: 'stromausfall' },
  { id: 'creepshow-gewitter', play: 'Creepshow', year: 2026, title: 'Gewitter über der Open-Air-Bühne', stat: 'im', twist: 'openAir' },
  { id: 'creepshow-fluch', play: 'Creepshow', year: 2026, title: 'Der Fluch erwacht', stat: 'bp', twist: 'kein' },
];

export const FINALE: SceneCard = {
  id: 'creepshow-premiere',
  play: 'Creepshow',
  year: 2026,
  title: 'Premiere',
  stat: 'all',
  twist: 'premiere',
  finale: true,
};
