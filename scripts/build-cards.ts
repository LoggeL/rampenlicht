// Karten-Pipeline: liest shared/data/team.json (Snapshot der Theater-Website),
// berechnet deterministisch Kartenwerte und schreibt shared/data/cards.json.
// Fotos werden aus next-theater kopiert, auf 512px beschnitten und als WebP
// nach client/public/cards/ geschrieben. Outputs werden committed.
//
// Aufruf: npm run cards

import fs from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import type { ActorCard, ActionCardDef, Klasse, SpecialId } from '../shared/engine/cards';

const ROOT = path.join(__dirname, '..');
const TEAM_JSON = path.join(ROOT, 'shared/data/team.json');
const SPECIALS_JSON = path.join(__dirname, 'specials.json');
const OUT_CARDS = path.join(ROOT, 'shared/data/cards.json');
const OUT_PHOTOS = path.join(ROOT, 'client/public/cards');
const AVATAR_DIR = 'C:/Users/Logge/Projects/next-theater/public/img/team/avatar';

interface TeamMember {
  id: string;
  name?: string;
  roles: (string | null)[];
  images: number;
}

interface TeamData {
  plays: { play: string; slug: string; year: number }[];
  current: TeamMember[];
  tech: { id: string; jobs: { job: string }[]; since: number; placeholderAvatar?: boolean }[];
}

// Rollen-Segmente, die NICHT als benannte Hauptrolle zählen
const NON_NAMED = new Set(['Ensemble', 'Bühnentechnik', 'Technik', 'Regie', 'Portrait']);

const clamp = (n: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, n));

function namedSegments(role: string): string[] {
  return role
    .split('/')
    .map((s) => s.trim())
    .filter((s) => s && !NON_NAMED.has(s));
}

function main() {
  const team: TeamData = JSON.parse(fs.readFileSync(TEAM_JSON, 'utf-8'));
  const specials: Record<string, SpecialId> = JSON.parse(fs.readFileSync(SPECIALS_JSON, 'utf-8'));
  const playCount = team.plays.length;
  const creepshowIndex = team.plays.findIndex((p) => p.slug === 'creepshow');
  if (creepshowIndex < 0) throw new Error('Creepshow nicht in plays gefunden');

  // --- Schauspielerkarten ---
  const raw = team.current.map((m) => {
    if (m.roles.length !== playCount)
      throw new Error(`${m.id}: roles-Länge ${m.roles.length} != plays-Länge ${playCount}`);
    const e = m.roles.filter((r) => r !== null).length;
    const h = m.roles.filter((r) => r !== null && namedSegments(r).length > 0).length;
    const ens = m.roles.filter(
      (r) => r !== null && r.split('/').some((s) => s.trim() === 'Ensemble')
    ).length;
    const recent = m.roles.slice(playCount - 4).filter((r) => r !== null).length;
    const creepshowRole = m.roles[creepshowIndex];
    const creepshowNamed = creepshowRole !== null && namedSegments(creepshowRole).length > 0;

    const bp = clamp(2 + h, 1, 10);
    const im = clamp(2 + ens + Math.floor(recent / 2), 1, 10);
    const ch = clamp(1 + Math.ceil(e / 2) + (creepshowNamed ? 1 : 0), 1, 10);

    // Untertitel: aktuellste benannte Rolle (Creepshow bevorzugt = letzter Eintrag)
    let subtitle = 'Ensemble';
    for (let i = playCount - 1; i >= 0; i--) {
      const r = m.roles[i];
      if (r === null) continue;
      const named = namedSegments(r);
      if (named.length > 0) {
        subtitle = named.join(' / ');
        break;
      }
    }

    return { m, e, bp, im, ch, subtitle, sum: bp + im + ch };
  });

  // Stärkeklassen: Terzile nach Stat-Summe (stabil sortiert, Tiebreak id)
  const sorted = [...raw].sort((a, b) => b.sum - a.sum || a.m.id.localeCompare(b.m.id));
  const n = sorted.length;
  const starCount = Math.ceil(n / 3);
  const stammCount = Math.ceil((n - starCount) / 2);
  const klasseOf = new Map<string, Klasse>();
  sorted.forEach((r, i) => {
    klasseOf.set(r.m.id, i < starCount ? 'star' : i < starCount + stammCount ? 'stamm' : 'newcomer');
  });

  // Namen deduplizieren (z.B. Lina vs. LinaK)
  const seen = new Map<string, number>();
  const displayName = (m: TeamMember) => {
    const base = m.name ?? m.id;
    const count = seen.get(base) ?? 0;
    seen.set(base, count + 1);
    if (count === 0) return base;
    // Suffix aus der id ableiten: "LinaK" -> "Lina K."
    const suffix = m.id.startsWith(base) && m.id.length > base.length ? m.id.slice(base.length) : m.id[0];
    return `${base} ${suffix}.`;
  };

  const actors: ActorCard[] = raw.map((r) => {
    const klasse = klasseOf.get(r.m.id)!;
    const special: SpecialId | undefined =
      specials[r.m.id] ?? (klasse === 'newcomer' ? 'frischesGesicht' : undefined);
    return {
      id: r.m.id,
      name: displayName(r.m),
      subtitle: r.subtitle,
      photo: `/cards/${r.m.id}.webp`,
      e: r.e,
      bp: r.bp,
      im: r.im,
      ch: r.ch,
      klasse,
      ...(special ? { special } : {}),
    };
  });

  // --- Aktionskarten (Crew als Motive) ---
  const actions: ActionCardDef[] = [
    { id: 'souffleuse', name: 'Souffleuse', description: 'Dein Schauspieler erhält +2 auf die gewertete Eigenschaft.', icon: 'BookOpen' },
    { id: 'regieanweisung', name: 'Regieanweisung', description: 'Dein Schauspieler erhält +1 auf alle Eigenschaften.', photo: '/cards/Sebastian.webp', icon: 'Megaphone' },
    { id: 'lichtausfall', name: 'Lichtausfall', description: 'Alle Gegner erhalten −2 auf die gewertete Eigenschaft.', photo: '/cards/Florian.webp', icon: 'LightbulbOff' },
    { id: 'tontechnik', name: 'Tontechnik', description: 'Dein Schauspieler erhält +3 Charisma.', photo: '/cards/Wolfgang.webp', icon: 'Headphones' },
    { id: 'pyrotechnik', name: 'Pyrotechnik', description: 'Dein Schauspieler erhält +3 Bühnenpräsenz.', photo: '/cards/Leo.webp', icon: 'Flame' },
    { id: 'technikprobe', name: 'Technikprobe', description: 'Der Szenen-Twist gilt nicht für deinen Schauspieler.', photo: '/cards/Christian.webp', icon: 'Wrench' },
    { id: 'kostuemwechsel', name: 'Kostümwechsel', description: 'Dein Schauspieler kopiert den höchsten Basiswert der gewerteten Eigenschaft auf der Bühne.', photo: '/cards/Cathrin.webp', icon: 'Shirt' },
    { id: 'textblackout', name: 'Textblackout', description: 'Der gegnerische Schauspieler mit der höchsten Erfahrung erhält −3.', icon: 'CircleSlash' },
    { id: 'zweiteBesetzung', name: 'Zweite Besetzung', description: 'Setze 2 Schauspieler ein – der bessere Wert zählt.', photo: '/cards/Maren.webp', icon: 'Users' },
    { id: 'probenpause', name: 'Probenpause', description: 'Dein Schauspieler kehrt nach der Szene auf die Hand zurück.', icon: 'Coffee' },
    { id: 'claqueure', name: 'Claqueure', description: '+1 Applaus sofort, unabhängig vom Szenenausgang.', icon: 'HandMetal' },
    { id: 'websiteHype', name: 'Website-Hype', description: 'Ziehe nach der Szene 2 Aktionskarten.', photo: '/cards/Logge.webp', icon: 'Globe' },
  ];

  // --- Assertions ---
  if (actors.length < 20) throw new Error(`Nur ${actors.length} Schauspieler – zu wenig für 4 Spieler`);
  for (const a of actors) {
    for (const k of ['bp', 'im', 'ch'] as const) {
      if (!Number.isInteger(a[k]) || a[k] < 1 || a[k] > 10)
        throw new Error(`${a.id}: ${k}=${a[k]} außerhalb [1,10]`);
    }
    if (!Number.isInteger(a.e) || a.e < 1) throw new Error(`${a.id}: Erfahrung ${a.e} ungültig`);
  }
  const byKlasse = (k: Klasse) => actors.filter((a) => a.klasse === k).length;
  if (byKlasse('star') < 8 || byKlasse('stamm') < 8 || byKlasse('newcomer') < 4)
    throw new Error(
      `Terzile zu klein für 4 Spieler: star=${byKlasse('star')} stamm=${byKlasse('stamm')} newcomer=${byKlasse('newcomer')}`
    );

  // --- Fotos ---
  fs.mkdirSync(OUT_PHOTOS, { recursive: true });
  const photoIds = new Set<string>(actors.map((a) => a.id));
  for (const act of actions) {
    if (act.photo) photoIds.add(path.basename(act.photo, '.webp'));
  }

  const jobs: Promise<unknown>[] = [];
  for (const id of photoIds) {
    const src = path.join(AVATAR_DIR, `${id}.jpg`);
    if (!fs.existsSync(src)) throw new Error(`Foto fehlt: ${src}`);
    jobs.push(
      sharp(src)
        .resize(512, 512, { fit: 'cover', position: 'attention' })
        .webp({ quality: 82 })
        .toFile(path.join(OUT_PHOTOS, `${id}.webp`))
    );
  }

  Promise.all(jobs).then(() => {
    fs.writeFileSync(OUT_CARDS, JSON.stringify({ actors, actions }, null, 2) + '\n');
    const stars = actors.filter((a) => a.klasse === 'star').map((a) => `${a.name}(${a.bp}/${a.im}/${a.ch})`);
    console.log(`✓ ${actors.length} Schauspielerkarten, ${actions.length} Aktionskarten, ${photoIds.size} Fotos`);
    console.log(`  Stars: ${stars.join(', ')}`);
    console.log(`  Klassen: star=${byKlasse('star')} stamm=${byKlasse('stamm')} newcomer=${byKlasse('newcomer')}`);
  });
}

main();
