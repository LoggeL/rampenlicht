// Kartendefinitionen – Typen für Schauspieler-, Aktions- und Szenenkarten

export type StatKey = 'bp' | 'im' | 'ch';

export type SpecialId =
  | 'regie'
  | 'routine'
  | 'praktikant'
  | 'prinzessin'
  | 'graf'
  | 'duesterwald'
  | 'urgestein'
  | 'frischesGesicht';

export type Klasse = 'star' | 'stamm' | 'newcomer';

export interface ActorCard {
  id: string;
  name: string;
  subtitle: string;
  photo: string;
  e: number; // Erfahrung (Anzahl Produktionen)
  bp: number; // Bühnenpräsenz
  im: number; // Improvisation
  ch: number; // Charisma
  klasse: Klasse;
  special?: SpecialId;
}

export type ActionId =
  | 'souffleuse'
  | 'regieanweisung'
  | 'lichtausfall'
  | 'tontechnik'
  | 'pyrotechnik'
  | 'technikprobe'
  | 'kostuemwechsel'
  | 'textblackout'
  | 'zweiteBesetzung'
  | 'probenpause'
  | 'claqueure'
  | 'websiteHype';

export interface ActionCardDef {
  id: ActionId;
  name: string;
  description: string;
  photo?: string; // Crew-Foto (optional)
  icon: string; // lucide icon name
}

export type TwistId =
  | 'openAir'
  | 'premiere'
  | 'technikpanne'
  | 'lampenfieber'
  | 'stromausfall'
  | 'publikumsliebling'
  | 'kein';

export interface SceneCard {
  id: string;
  play: string;
  year: number;
  title: string;
  stat: StatKey | 'all'; // 'all' nur im Finale
  twist: TwistId;
  finale?: boolean;
}

export interface CardsData {
  actors: ActorCard[];
  actions: ActionCardDef[];
}

export const STAT_NAMES: Record<StatKey, string> = {
  bp: 'Bühnenpräsenz',
  im: 'Improvisation',
  ch: 'Charisma',
};

export const KLASSE_NAMES: Record<Klasse, string> = {
  star: 'Star',
  stamm: 'Stammbesetzung',
  newcomer: 'Newcomer',
};

export const SPECIAL_INFO: Record<SpecialId, { name: string; description: string }> = {
  regie: { name: 'Regie', description: 'Gewinnt dieser Schauspieler die Szene, gibt es +1 Applaus extra.' },
  routine: { name: 'Hauptrollen-Routine', description: 'Ignoriert negative Szenen-Twists.' },
  praktikant: { name: 'Praktikant', description: 'Nach der Szene ziehst du 1 Aktionskarte.' },
  prinzessin: { name: 'Prinzessin', description: '+2, wenn Charisma gewertet wird.' },
  graf: { name: 'Graf', description: '+2, wenn Bühnenpräsenz gewertet wird.' },
  duesterwald: { name: 'Düsterwald', description: 'Alle Gegner erhalten −1 in dieser Szene.' },
  urgestein: { name: 'Urgestein', description: '+1 je bereits eingesetztem eigenen Schauspieler in diesem Akt.' },
  frischesGesicht: { name: 'Frisches Gesicht', description: '+3 beim ersten Einsatz im Spiel.' },
};

export const TWIST_INFO: Record<TwistId, { name: string; description: string }> = {
  openAir: { name: 'Open Air', description: 'Wind und Wetter: Alle Schauspieler −1 Bühnenpräsenz.' },
  premiere: { name: 'Premiere', description: 'Der Sieger dieser Szene erhält +1 Applaus extra.' },
  technikpanne: { name: 'Technikpanne', description: 'Aktionskarten sind in dieser Szene wirkungslos.' },
  lampenfieber: { name: 'Lampenfieber', description: 'Schauspieler mit Erfahrung ≤ 3 erhalten +2.' },
  stromausfall: { name: 'Stromausfall', description: 'Spezialitäten sind in dieser Szene inaktiv.' },
  publikumsliebling: { name: 'Publikumsliebling', description: 'Alle erhalten zusätzlich +⌊Charisma/2⌋.' },
  kein: { name: '', description: '' },
};
