import { describe, expect, it } from 'vitest';
import cardsJson from '../data/cards.json';
import { FINALE, SCENE_POOL } from '../data/scenes';
import type { ActionId, CardsData, SceneCard, TwistId } from './cards';
import { ACTION_HAND_LIMIT, APPLAUS_TABLE } from './constants';
import { allCommitted, applyAction, validateAction, type GameAction } from './engine';
import { resolveScene } from './resolve';
import { rngSeed, rngShuffle } from './rng';
import { actorById, setupGame, type GameState } from './state';
import { redactStateFor } from './views';

const cards = cardsJson as CardsData;

const P2 = [
  { id: 'p1', nickname: 'Anna' },
  { id: 'p2', nickname: 'Ben' },
];
const P4 = [
  ...P2,
  { id: 'p3', nickname: 'Cleo' },
  { id: 'p4', nickname: 'Dario' },
];

function makeScene(stat: SceneCard['stat'], twist: TwistId): SceneCard {
  return { id: `test-${stat}-${twist}`, play: 'Test', year: 2026, title: 'Test', stat, twist };
}

/** Spiel mit kontrollierter erster Szene aufsetzen */
function setupWithScene(scene: SceneCard, players = P2, seed = 42): GameState {
  const state = setupGame(players, seed, cards, SCENE_POOL, FINALE);
  state.scenes[0] = scene;
  return state;
}

/** Einen Schauspieler gezielt in die Hand eines Spielers legen */
function giveActor(state: GameState, playerId: string, actorId: string) {
  for (const p of state.players) {
    const i = p.hand.indexOf(actorId);
    if (i >= 0) p.hand.splice(i, 1);
  }
  for (const k of ['star', 'stamm', 'newcomer'] as const) {
    const i = state.reserve[k].indexOf(actorId);
    if (i >= 0) state.reserve[k].splice(i, 1);
  }
  state.players.find((p) => p.id === playerId)!.hand.push(actorId);
}

function giveAction(state: GameState, playerId: string, actionId: ActionId) {
  state.players.find((p) => p.id === playerId)!.actionHand.push(actionId);
}

function commitBoth(
  state: GameState,
  c1: { actorId: string; actionId?: ActionId; secondActorId?: string },
  c2: { actorId: string; actionId?: ActionId; secondActorId?: string }
): GameState {
  let s = applyAction(state, { type: 'commit', playerId: 'p1', commit: c1 }, cards);
  s = applyAction(s, { type: 'commit', playerId: 'p2', commit: c2 }, cards);
  return applyAction(s, { type: 'resolve' }, cards);
}

function resultOf(state: GameState, playerId: string) {
  return state.lastResolution!.results.find((r) => r.playerId === playerId)!;
}

// Feste Test-Schauspieler (Werte aus cards.json, deterministisch generiert)
const carina = actorById(cards, 'Carina'); // routine, Star, BP 10
const sebastian = actorById(cards, 'Sebastian'); // regie
const hendrik = actorById(cards, 'Hendrik'); // Newcomer, frischesGesicht, E=1
const logge = actorById(cards, 'Logge');
const yunus = actorById(cards, 'Yunus'); // duesterwald
const louis = actorById(cards, 'Louis'); // graf
const nele = actorById(cards, 'Nele'); // prinzessin
const maximilian = actorById(cards, 'Maximilian'); // urgestein
const niko = actorById(cards, 'Niko'); // praktikant

describe('Setup & Austeilen', () => {
  it('teilt stratifizierte Hände ohne Duplikate aus (4 Spieler)', () => {
    const state = setupGame(P4, 7, cards, SCENE_POOL, FINALE);
    const all = state.players.flatMap((p) => p.hand);
    expect(new Set(all).size).toBe(20);
    for (const p of state.players) {
      expect(p.hand).toHaveLength(5);
      const klassen = p.hand.map((id) => actorById(cards, id).klasse);
      expect(klassen.filter((k) => k === 'star')).toHaveLength(2);
      expect(klassen.filter((k) => k === 'stamm')).toHaveLength(2);
      expect(klassen.filter((k) => k === 'newcomer')).toHaveLength(1);
      expect(p.actionHand).toHaveLength(3);
    }
    expect(state.scenes).toHaveLength(9);
    expect(state.scenes[8].finale).toBe(true);
  });

  it('ist deterministisch: gleicher Seed ⇒ gleiches Setup', () => {
    const a = setupGame(P4, 123, cards, SCENE_POOL, FINALE);
    const b = setupGame(P4, 123, cards, SCENE_POOL, FINALE);
    expect(a).toEqual(b);
    const c = setupGame(P4, 124, cards, SCENE_POOL, FINALE);
    expect(c.players[0].hand).not.toEqual(a.players[0].hand);
  });
});

describe('RNG', () => {
  it('shuffle ist deterministisch und permutiert', () => {
    const arr = [1, 2, 3, 4, 5, 6, 7, 8];
    const [a] = rngShuffle(arr, rngSeed(1));
    const [b] = rngShuffle(arr, rngSeed(1));
    expect(a).toEqual(b);
    expect([...a].sort((x, y) => x - y)).toEqual(arr);
  });
});

describe('Commit-Validierung', () => {
  it('lehnt fremde Karten und falsche Phasen ab', () => {
    const state = setupWithScene(makeScene('bp', 'kein'));
    const notInHand = cards.actors.find((a) => !state.players[0].hand.includes(a.id))!;
    expect(
      validateAction(state, { type: 'commit', playerId: 'p1', commit: { actorId: notInHand.id } }, cards)
    ).toBeTruthy();
    expect(
      validateAction(state, { type: 'commit', playerId: 'p1', commit: { actorId: state.players[0].hand[0] } }, cards)
    ).toBeNull();
    expect(
      validateAction(
        state,
        { type: 'commit', playerId: 'p1', commit: { actorId: state.players[0].hand[0], secondActorId: state.players[0].hand[1] } },
        cards
      )
    ).toBeTruthy(); // secondActor ohne zweiteBesetzung
  });

  it('zweiteBesetzung verlangt zweiten Schauspieler', () => {
    const state = setupWithScene(makeScene('bp', 'kein'));
    giveAction(state, 'p1', 'zweiteBesetzung');
    const [a1, a2] = state.players[0].hand;
    expect(
      validateAction(state, { type: 'commit', playerId: 'p1', commit: { actorId: a1, actionId: 'zweiteBesetzung' } }, cards)
    ).toBeTruthy();
    expect(
      validateAction(
        state,
        { type: 'commit', playerId: 'p1', commit: { actorId: a1, actionId: 'zweiteBesetzung', secondActorId: a2 } },
        cards
      )
    ).toBeNull();
  });
});

describe('Resolution: Basis & Tiebreaks', () => {
  it('höherer Wert gewinnt, Applaus nach Tabelle', () => {
    const state = setupWithScene(makeScene('bp', 'kein'));
    giveActor(state, 'p1', 'Carina'); // BP 10
    giveActor(state, 'p2', 'Hendrik'); // BP 3
    const s = commitBoth(state, { actorId: 'Carina' }, { actorId: 'Hendrik' });
    expect(resultOf(s, 'p1').placement).toBe(1);
    expect(resultOf(s, 'p1').applausGained).toBe(APPLAUS_TABLE[2][0]);
    expect(resultOf(s, 'p2').applausGained).toBe(APPLAUS_TABLE[2][1]);
    expect(s.players.find((p) => p.id === 'p1')!.scenesWon).toBe(1);
  });

  it('Gleichstand: höhere Erfahrung gewinnt', () => {
    const state = setupWithScene(makeScene('bp', 'kein'));
    // Zwei Schauspieler mit gleichem BP, unterschiedlicher Erfahrung suchen
    const pairs: [typeof carina, typeof carina][] = [];
    for (const a of cards.actors)
      for (const b of cards.actors)
        if (a.id !== b.id && a.bp === b.bp && a.e > b.e) pairs.push([a, b]);
    expect(pairs.length).toBeGreaterThan(0);
    const [hi, lo] = pairs[0];
    giveActor(state, 'p1', lo.id);
    giveActor(state, 'p2', hi.id);
    const s = commitBoth(state, { actorId: lo.id }, { actorId: hi.id });
    expect(resultOf(s, 'p2').placement).toBe(1);
  });

  it('kompletter Gleichstand: Sitzreihenfolge ab Startspieler entscheidet', () => {
    // Elena und Nela: identisches BP und E, keine Spezialitäten
    const state = setupWithScene(makeScene('bp', 'kein'));
    giveActor(state, 'p1', 'Elena');
    giveActor(state, 'p2', 'Nela');
    state.startSeat = 1; // p2 ist Startspieler
    const s = commitBoth(state, { actorId: 'Elena' }, { actorId: 'Nela' });
    expect(resultOf(s, 'p1').value).toBe(resultOf(s, 'p2').value);
    expect(resultOf(s, 'p2').placement).toBe(1); // p2 sitzt ab Startspieler früher

    const state2 = setupWithScene(makeScene('bp', 'kein'));
    giveActor(state2, 'p1', 'Elena');
    giveActor(state2, 'p2', 'Nela');
    state2.startSeat = 0; // p1 ist Startspieler
    const s2 = commitBoth(state2, { actorId: 'Elena' }, { actorId: 'Nela' });
    expect(resultOf(s2, 'p1').placement).toBe(1);
  });
});

describe('Twists', () => {
  it('openAir: −1 BP, Routine ignoriert es', () => {
    const state = setupWithScene(makeScene('bp', 'openAir'));
    giveActor(state, 'p1', 'Carina'); // routine
    giveActor(state, 'p2', 'Logge');
    const s = commitBoth(state, { actorId: 'Carina' }, { actorId: 'Logge' });
    expect(resultOf(s, 'p1').actors[0].twistDelta).toBe(0); // Routine
    expect(resultOf(s, 'p2').actors[0].twistDelta).toBe(-1);
  });

  it('openAir wirkt nicht auf Nicht-BP-Wertungen', () => {
    const state = setupWithScene(makeScene('ch', 'openAir'));
    giveActor(state, 'p1', 'Logge');
    giveActor(state, 'p2', 'Hendrik');
    const s = commitBoth(state, { actorId: 'Logge' }, { actorId: 'Hendrik' });
    expect(resultOf(s, 'p1').actors[0].twistDelta).toBe(0);
  });

  it('lampenfieber: +2 für E ≤ 3', () => {
    const state = setupWithScene(makeScene('bp', 'lampenfieber'));
    giveActor(state, 'p1', 'Hendrik'); // E=1
    giveActor(state, 'p2', 'Logge'); // E=11
    const s = commitBoth(state, { actorId: 'Hendrik' }, { actorId: 'Logge' });
    expect(resultOf(s, 'p1').actors[0].twistDelta).toBe(2);
    expect(resultOf(s, 'p2').actors[0].twistDelta).toBe(0);
  });

  it('publikumsliebling: +⌊CH/2⌋ für alle', () => {
    const state = setupWithScene(makeScene('bp', 'publikumsliebling'));
    giveActor(state, 'p1', 'Logge');
    giveActor(state, 'p2', 'Hendrik');
    const s = commitBoth(state, { actorId: 'Logge' }, { actorId: 'Hendrik' });
    expect(resultOf(s, 'p1').actors[0].twistDelta).toBe(Math.floor(logge.ch / 2));
    expect(resultOf(s, 'p2').actors[0].twistDelta).toBe(Math.floor(hendrik.ch / 2));
  });

  it('technikpanne: Aktionskarten wirkungslos (aber verbraucht)', () => {
    const state = setupWithScene(makeScene('bp', 'technikpanne'));
    giveActor(state, 'p1', 'Hendrik');
    giveActor(state, 'p2', 'Logge');
    giveAction(state, 'p1', 'souffleuse');
    const before = state.players[0].actionHand.length;
    const s = commitBoth(state, { actorId: 'Hendrik', actionId: 'souffleuse' }, { actorId: 'Logge' });
    expect(resultOf(s, 'p1').actors[0].actionDelta).toBe(0);
    expect(resultOf(s, 'p1').actionBlocked).toBe(true);
    expect(s.players[0].actionHand.length).toBe(before - 1);
  });

  it('stromausfall: Spezialitäten inaktiv', () => {
    const state = setupWithScene(makeScene('bp', 'stromausfall'));
    giveActor(state, 'p1', 'Louis'); // graf: +2 bei BP
    giveActor(state, 'p2', 'Logge');
    const s = commitBoth(state, { actorId: 'Louis' }, { actorId: 'Logge' });
    expect(resultOf(s, 'p1').actors[0].specialDelta).toBe(0);
  });

  it('premiere: Sieger +1 Applaus', () => {
    const state = setupWithScene(makeScene('bp', 'premiere'));
    giveActor(state, 'p1', 'Carina');
    giveActor(state, 'p2', 'Hendrik');
    const s = commitBoth(state, { actorId: 'Carina' }, { actorId: 'Hendrik' });
    expect(resultOf(s, 'p1').applausGained).toBe(APPLAUS_TABLE[2][0] + 1);
  });
});

describe('Spezialitäten', () => {
  it('graf: +2 bei BP-Wertung, nicht bei CH', () => {
    let state = setupWithScene(makeScene('bp', 'kein'));
    giveActor(state, 'p1', 'Louis');
    giveActor(state, 'p2', 'Logge');
    let s = commitBoth(state, { actorId: 'Louis' }, { actorId: 'Logge' });
    expect(resultOf(s, 'p1').actors[0].specialDelta).toBe(2);

    state = setupWithScene(makeScene('ch', 'kein'));
    giveActor(state, 'p1', 'Louis');
    giveActor(state, 'p2', 'Logge');
    s = commitBoth(state, { actorId: 'Louis' }, { actorId: 'Logge' });
    expect(resultOf(s, 'p1').actors[0].specialDelta).toBe(0);
  });

  it('prinzessin: +2 bei CH-Wertung', () => {
    const state = setupWithScene(makeScene('ch', 'kein'));
    giveActor(state, 'p1', 'Nele');
    giveActor(state, 'p2', 'Logge');
    const s = commitBoth(state, { actorId: 'Nele' }, { actorId: 'Logge' });
    expect(resultOf(s, 'p1').actors[0].specialDelta).toBe(2);
  });

  it('duesterwald: alle Gegner −1', () => {
    const state = setupWithScene(makeScene('bp', 'kein'));
    giveActor(state, 'p1', 'Yunus');
    giveActor(state, 'p2', 'Logge');
    const s = commitBoth(state, { actorId: 'Yunus' }, { actorId: 'Logge' });
    expect(resultOf(s, 'p2').actors[0].debuffDelta).toBe(-1);
    expect(resultOf(s, 'p1').actors[0].debuffDelta).toBe(0);
  });

  it('urgestein: +1 je Schauspieler in eigener Garderobe', () => {
    const state = setupWithScene(makeScene('im', 'kein'));
    giveActor(state, 'p1', 'Maximilian');
    giveActor(state, 'p2', 'Logge');
    state.players[0].garderobe = ['Carina', 'Till']; // 2 bereits eingesetzt
    const s = commitBoth(state, { actorId: 'Maximilian' }, { actorId: 'Logge' });
    expect(resultOf(s, 'p1').actors[0].specialDelta).toBe(2);
  });

  it('frischesGesicht: +3 nur beim ersten Einsatz', () => {
    const state = setupWithScene(makeScene('bp', 'kein'));
    giveActor(state, 'p1', 'Hendrik');
    giveActor(state, 'p2', 'Logge');
    const s = commitBoth(state, { actorId: 'Hendrik' }, { actorId: 'Logge' });
    expect(resultOf(s, 'p1').actors[0].specialDelta).toBe(3);

    // zweiter Einsatz: kein Bonus mehr
    const state2 = setupWithScene(makeScene('bp', 'kein'));
    giveActor(state2, 'p1', 'Hendrik');
    giveActor(state2, 'p2', 'Logge');
    state2.players[0].usedActorIds = ['Hendrik'];
    const s2 = commitBoth(state2, { actorId: 'Hendrik' }, { actorId: 'Logge' });
    expect(resultOf(s2, 'p1').actors[0].specialDelta).toBe(0);
  });

  it('regie: +1 Applaus bei Szenensieg', () => {
    const state = setupWithScene(makeScene('ch', 'kein'));
    giveActor(state, 'p1', 'Sebastian'); // CH 9
    giveActor(state, 'p2', 'Hendrik');
    const s = commitBoth(state, { actorId: 'Sebastian' }, { actorId: 'Hendrik' });
    expect(resultOf(s, 'p1').placement).toBe(1);
    expect(resultOf(s, 'p1').bonuses).toContainEqual({ source: 'Regie', amount: 1 });
  });

  it('praktikant: zieht nach der Szene 1 Aktionskarte', () => {
    const state = setupWithScene(makeScene('bp', 'kein'));
    giveActor(state, 'p1', 'Niko');
    giveActor(state, 'p2', 'Logge');
    const before = state.players[0].actionHand.length;
    const s = commitBoth(state, { actorId: 'Niko' }, { actorId: 'Logge' });
    expect(s.players[0].actionHand.length).toBe(before + 1);
  });

  it('kritikerlob: Szenensieg mit Newcomer gibt +1', () => {
    const state = setupWithScene(makeScene('bp', 'kein'));
    giveActor(state, 'p1', 'Hendrik'); // Newcomer
    giveActor(state, 'p2', 'Marcella');
    giveAction(state, 'p1', 'pyrotechnik');
    const s = commitBoth(state, { actorId: 'Hendrik', actionId: 'pyrotechnik' }, { actorId: 'Marcella' });
    if (resultOf(s, 'p1').placement === 1) {
      expect(resultOf(s, 'p1').bonuses).toContainEqual({ source: 'Kritikerlob', amount: 1 });
    }
  });
});

describe('Aktionskarten', () => {
  function actionTest(
    actionId: ActionId,
    scene: SceneCard,
    check: (s: GameState) => void,
    a1 = 'Logge',
    a2 = 'Till'
  ) {
    const state = setupWithScene(scene);
    giveActor(state, 'p1', a1);
    giveActor(state, 'p2', a2);
    giveAction(state, 'p1', actionId);
    const s = commitBoth(state, { actorId: a1, actionId }, { actorId: a2 });
    check(s);
  }

  it('souffleuse: +2', () =>
    actionTest('souffleuse', makeScene('im', 'kein'), (s) =>
      expect(resultOf(s, 'p1').actors[0].actionDelta).toBe(2)
    ));

  it('regieanweisung: +1 (Finale: +3)', () => {
    actionTest('regieanweisung', makeScene('im', 'kein'), (s) =>
      expect(resultOf(s, 'p1').actors[0].actionDelta).toBe(1)
    );
    actionTest('regieanweisung', { ...makeScene('all', 'kein') }, (s) =>
      expect(resultOf(s, 'p1').actors[0].actionDelta).toBe(3)
    );
  });

  it('lichtausfall: Gegner −2', () =>
    actionTest('lichtausfall', makeScene('bp', 'kein'), (s) => {
      expect(resultOf(s, 'p2').actors[0].debuffDelta).toBe(-2);
      expect(resultOf(s, 'p1').actors[0].debuffDelta).toBe(0);
    }));

  it('tontechnik: +3 nur bei CH', () => {
    actionTest('tontechnik', makeScene('ch', 'kein'), (s) =>
      expect(resultOf(s, 'p1').actors[0].actionDelta).toBe(3)
    );
    actionTest('tontechnik', makeScene('bp', 'kein'), (s) =>
      expect(resultOf(s, 'p1').actors[0].actionDelta).toBe(0)
    );
  });

  it('pyrotechnik: +3 nur bei BP', () =>
    actionTest('pyrotechnik', makeScene('bp', 'kein'), (s) =>
      expect(resultOf(s, 'p1').actors[0].actionDelta).toBe(3)
    ));

  it('kostuemwechsel: kopiert höchsten Basiswert der Bühne', () =>
    actionTest(
      'kostuemwechsel',
      makeScene('bp', 'kein'),
      (s) => {
        const r = resultOf(s, 'p1');
        expect(r.actors[0].base + r.actors[0].actionDelta).toBe(carina.bp);
      },
      'Hendrik',
      'Carina'
    ));

  it('textblackout: erfahrenster Gegner −3', () =>
    actionTest(
      'textblackout',
      makeScene('bp', 'kein'),
      (s) => expect(resultOf(s, 'p2').actors[0].debuffDelta).toBe(-3),
      'Hendrik',
      'Logge'
    ));

  it('technikprobe: Twist gilt nicht für eigenen Schauspieler', () =>
    actionTest('technikprobe', makeScene('bp', 'openAir'), (s) => {
      expect(resultOf(s, 'p1').actors[0].twistDelta).toBe(0);
      expect(resultOf(s, 'p2').actors[0].twistDelta).toBe(-1);
    }));

  it('technikprobe negiert stromausfall: eigene Spezialität aktiv', () => {
    const state = setupWithScene(makeScene('bp', 'stromausfall'));
    giveActor(state, 'p1', 'Louis'); // graf
    giveActor(state, 'p2', 'Logge');
    giveAction(state, 'p1', 'technikprobe');
    const s = commitBoth(state, { actorId: 'Louis', actionId: 'technikprobe' }, { actorId: 'Logge' });
    expect(resultOf(s, 'p1').actors[0].specialDelta).toBe(2);
  });

  it('zweiteBesetzung: besserer Wert zählt, beide in die Garderobe', () => {
    const state = setupWithScene(makeScene('bp', 'kein'));
    giveActor(state, 'p1', 'Hendrik');
    giveActor(state, 'p1', 'Carina');
    giveActor(state, 'p2', 'Logge');
    giveAction(state, 'p1', 'zweiteBesetzung');
    const s = commitBoth(
      state,
      { actorId: 'Hendrik', actionId: 'zweiteBesetzung', secondActorId: 'Carina' },
      { actorId: 'Logge' }
    );
    const r = resultOf(s, 'p1');
    expect(r.actors).toHaveLength(2);
    expect(r.chosenActorId).toBe('Carina');
    const p1 = s.players.find((p) => p.id === 'p1')!;
    expect(p1.garderobe).toContain('Hendrik');
    expect(p1.garderobe).toContain('Carina');
  });

  it('probenpause: Schauspieler kehrt auf die Hand zurück', () => {
    const state = setupWithScene(makeScene('bp', 'kein'));
    giveActor(state, 'p1', 'Carina');
    giveActor(state, 'p2', 'Logge');
    giveAction(state, 'p1', 'probenpause');
    const s = commitBoth(state, { actorId: 'Carina', actionId: 'probenpause' }, { actorId: 'Logge' });
    const p1 = s.players.find((p) => p.id === 'p1')!;
    expect(p1.hand).toContain('Carina');
    expect(p1.garderobe).not.toContain('Carina');
    expect(p1.usedActorIds).toContain('Carina');
  });

  it('claqueure: +1 Applaus auch bei Niederlage', () => {
    const state = setupWithScene(makeScene('bp', 'kein'));
    giveActor(state, 'p1', 'Hendrik');
    giveActor(state, 'p2', 'Carina');
    giveAction(state, 'p1', 'claqueure');
    const s = commitBoth(state, { actorId: 'Hendrik', actionId: 'claqueure' }, { actorId: 'Carina' });
    expect(resultOf(s, 'p1').placement).toBe(2);
    expect(resultOf(s, 'p1').applausGained).toBe(APPLAUS_TABLE[2][1] + 1);
  });

  it('websiteHype: zieht 2 Aktionskarten', () => {
    const state = setupWithScene(makeScene('bp', 'kein'));
    giveActor(state, 'p1', 'Logge');
    giveActor(state, 'p2', 'Till');
    giveAction(state, 'p1', 'websiteHype');
    const before = state.players[0].actionHand.length;
    const s = commitBoth(state, { actorId: 'Logge', actionId: 'websiteHype' }, { actorId: 'Till' });
    // -1 (gespielt) +2 (gezogen)
    expect(s.players[0].actionHand.length).toBe(before + 1);
  });
});

describe('Spielablauf', () => {
  function autoPlayScene(s: GameState): GameState {
    for (const p of s.players) {
      if (!p.commit) s = applyAction(s, { type: 'autoCommit', playerId: p.id }, cards);
    }
    s = applyAction(s, { type: 'resolve' }, cards);
    return applyAction(s, { type: 'advance' }, cards);
  }

  function autoPlayGame(seed: number, players = P2): GameState {
    let s = setupGame(players, seed, cards, SCENE_POOL, FINALE);
    while (s.phase !== 'gameEnd') {
      if (s.phase === 'commit') s = autoPlayScene(s);
      else if (s.phase === 'aktEnd') s = applyAction(s, { type: 'advance' }, cards);
    }
    return s;
  }

  it('komplette Partie: 9 Szenen, Garderobe-Reset, Sieger bestimmt', () => {
    const s = autoPlayGame(99, P4);
    expect(s.phase).toBe('gameEnd');
    expect(s.winnerIds!.length).toBeGreaterThan(0);
    expect(s.sceneIndex).toBe(8);
    const totalWon = s.players.reduce((sum, p) => sum + p.scenesWon, 0);
    expect(totalWon).toBe(9);
    for (const p of s.players) expect(p.applaus).toBeGreaterThanOrEqual(0);
  });

  it('Akt-Ende: Garderobe zurück, Nachziehen mit Sonderprobe', () => {
    let s = setupGame(P2, 5, cards, SCENE_POOL, FINALE);
    for (let i = 0; i < 3; i++) s = autoPlayScene(s);
    expect(s.phase).toBe('aktEnd');
    for (const p of s.players) {
      expect(p.hand.length).toBe(5);
      expect(p.garderobe.length).toBe(0);
    }
    const loser = [...s.players].sort((a, b) => a.applaus - b.applaus)[0];
    const winner = s.players.find((p) => p.id !== loser.id)!;
    if (loser.applaus < winner.applaus) {
      expect(loser.actionHand.length).toBeGreaterThanOrEqual(winner.actionHand.length);
    }
  });

  it('Akt 3 zählt doppelt', () => {
    let s = setupGame(P2, 11, cards, SCENE_POOL, FINALE);
    s.sceneIndex = 6; // Akt 3, Szene 7
    s.scenes[6] = makeScene('bp', 'kein');
    for (const p of s.players) if (!p.commit) s = applyAction(s, { type: 'autoCommit', playerId: p.id }, cards);
    s = applyAction(s, { type: 'resolve' }, cards);
    const winner = s.lastResolution!.results.find((r) => r.placement === 1)!;
    expect(s.lastResolution!.actMultiplier).toBe(2);
    expect(winner.applausGained).toBe(APPLAUS_TABLE[2][0] * 2);
  });

  it('Handlimit wird beim Verlassen des Akt-Endes durchgesetzt', () => {
    let s = setupGame(P2, 5, cards, SCENE_POOL, FINALE);
    s.phase = 'aktEnd';
    s.sceneIndex = 2;
    s.players[0].actionHand = Array(9).fill('souffleuse') as ActionId[];
    s = applyAction(s, { type: 'advance' }, cards);
    expect(s.players[0].actionHand.length).toBe(ACTION_HAND_LIMIT);
  });

  it('Mulligan: tauscht gegen Karte derselben Klasse, nur 1x', () => {
    let s = setupGame(P2, 5, cards, SCENE_POOL, FINALE);
    s.phase = 'aktEnd';
    const p1 = s.players[0];
    const actorId = p1.hand[0];
    const klasse = actorById(cards, actorId).klasse;
    const reserveBefore = [...s.reserve[klasse]];
    s = applyAction(s, { type: 'mulligan', playerId: 'p1', actorId }, cards);
    const p1After = s.players[0];
    expect(p1After.hand).not.toContain(actorId);
    expect(p1After.hand.length).toBe(5);
    expect(reserveBefore).toContain(p1After.hand[4]); // Ersatz kam aus der Reserve
    expect(s.reserve[klasse]).toContain(actorId);
    expect(actorById(cards, p1After.hand[4]).klasse).toBe(klasse);
    expect(validateAction(s, { type: 'mulligan', playerId: 'p1', actorId: p1After.hand[0] }, cards)).toBeTruthy();
  });

  it('autoCommit nimmt ersten Handschauspieler ohne Aktionskarte', () => {
    let s = setupWithScene(makeScene('bp', 'kein'));
    const first = s.players[0].hand[0];
    s = applyAction(s, { type: 'autoCommit', playerId: 'p1' }, cards);
    expect(s.players[0].commit).toEqual({ actorId: first, auto: true });
    expect(allCommitted(s)).toBe(false);
  });

  it('Replay-Determinismus: gleiche Actions ⇒ identischer Endzustand', () => {
    const run = () => {
      let s = setupGame(P2, 777, cards, SCENE_POOL, FINALE);
      const actions: GameAction[] = [];
      while (s.phase !== 'gameEnd') {
        if (s.phase === 'commit') {
          for (const p of s.players) {
            if (!p.commit) {
              const a: GameAction = { type: 'commit', playerId: p.id, commit: { actorId: p.hand[p.hand.length - 1] } };
              actions.push(a);
              s = applyAction(s, a, cards);
            }
          }
          actions.push({ type: 'resolve' }, { type: 'advance' });
          s = applyAction(s, { type: 'resolve' }, cards);
          s = applyAction(s, { type: 'advance' }, cards);
        } else if (s.phase === 'aktEnd') {
          actions.push({ type: 'advance' });
          s = applyAction(s, { type: 'advance' }, cards);
        }
      }
      return { s, actions };
    };
    const a = run();
    const b = run();
    expect(a.s).toEqual(b.s);
    expect(a.actions).toEqual(b.actions);
  });
});

describe('Views (Redaction)', () => {
  it('verbirgt fremde Hände und Commits', () => {
    let s = setupWithScene(makeScene('bp', 'kein'), P4);
    s = applyAction(s, { type: 'commit', playerId: 'p2', commit: { actorId: s.players[1].hand[0] } }, cards);
    const view = redactStateFor(s, 'p1');
    expect(view.self.hand).toHaveLength(5);
    expect(view.opponents).toHaveLength(3);
    for (const o of view.opponents) {
      expect(o).not.toHaveProperty('hand');
      expect(o).not.toHaveProperty('actionHand');
      expect(o).not.toHaveProperty('commit');
      expect(o.handCount).toBe(5);
    }
    expect(view.opponents.find((o) => o.id === 'p2')!.committed).toBe(true);
    const json = JSON.stringify(view);
    for (const id of s.players[1].hand) {
      // fremde Hand-Ids dürfen nirgends in der View auftauchen (Garderobe ist leer)
      expect(json.includes(`"${id}"`)).toBe(false);
    }
  });
});

describe('Balance-Simulation', () => {
  it('1000 Zufallspartien: kein Crash, plausible Werte, Startspieler nicht dominant', () => {
    let firstSeatWins = 0;
    let games = 0;
    const totals: number[] = [];
    for (let seed = 1; seed <= 1000; seed++) {
      const playerCount = 2 + (seed % 3);
      const infos = ['p1', 'p2', 'p3', 'p4'].slice(0, playerCount).map((id, i) => ({ id, nickname: `S${i}` }));
      let s = setupGame(infos, seed, cards, SCENE_POOL, FINALE);
      let guard = 0;
      while (s.phase !== 'gameEnd' && guard++ < 100) {
        if (s.phase === 'commit') {
          for (const p of s.players) {
            if (!p.commit) {
              // pseudo-zufällige, aber deterministische Wahl
              const idx = (seed + guard + p.seat) % p.hand.length;
              s = applyAction(s, { type: 'commit', playerId: p.id, commit: { actorId: p.hand[idx] } }, cards);
            }
          }
          s = applyAction(s, { type: 'resolve' }, cards);
          s = applyAction(s, { type: 'advance' }, cards);
        } else if (s.phase === 'aktEnd') {
          s = applyAction(s, { type: 'advance' }, cards);
        }
      }
      expect(s.phase).toBe('gameEnd');
      games++;
      const winner = s.players.find((p) => p.id === s.winnerIds![0])!;
      totals.push(winner.applaus);
      if (winner.seat === 0) firstSeatWins++;
    }
    const avg = totals.reduce((a, b) => a + b, 0) / totals.length;
    // Siegerwerte im erwarteten Bereich (~20-45 Applaus)
    expect(avg).toBeGreaterThan(15);
    expect(avg).toBeLessThan(50);
    // Sitz 1 gewinnt nicht überproportional (bei 2-4 Spielern Basis ~38%)
    expect(firstSeatWins / games).toBeLessThan(0.55);
  }, 30000);
});
