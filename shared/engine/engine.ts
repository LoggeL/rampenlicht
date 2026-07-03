// Reducer: validateAction + applyAction. Server nutzt dies autoritativ.
// Alle Zufälle laufen über state.rng (seeded) – identische Actions ⇒ identischer Zustand.

import type { ActionId, CardsData, Klasse } from './cards';
import { ACT_END_DRAW, ACT_END_DRAW_LAST, ACTION_HAND_LIMIT, NUM_SCENES } from './constants';
import { resolveScene, seatOrder } from './resolve';
import { rngInt, rngShuffle } from './rng';
import { actorById, type Commit, type GameState, type PlayerState } from './state';

export type GameAction =
  | { type: 'commit'; playerId: string; commit: Commit }
  | { type: 'uncommit'; playerId: string }
  | { type: 'autoCommit'; playerId: string } // Server: Timeout/Autopilot
  | { type: 'resolve' } // Server: alle committed oder Timer abgelaufen
  | { type: 'advance' } // Server: reveal/aktEnd -> weiter
  | { type: 'mulligan'; playerId: string; actorId: string }
  | { type: 'discardAction'; playerId: string; actionId: ActionId };

export function allCommitted(state: GameState): boolean {
  return state.players.every((p) => p.commit !== null);
}

function playerOf(state: GameState, playerId: string): PlayerState | undefined {
  return state.players.find((p) => p.id === playerId);
}

/** null = gültig, sonst Fehlertext */
export function validateAction(
  state: GameState,
  action: GameAction,
  cards: CardsData
): string | null {
  switch (action.type) {
    case 'commit': {
      if (state.phase !== 'commit') return 'Gerade keine Commit-Phase';
      const p = playerOf(state, action.playerId);
      if (!p) return 'Unbekannter Spieler';
      const c = action.commit;
      if (!p.hand.includes(c.actorId)) return 'Schauspieler nicht auf der Hand';
      if (c.actionId !== undefined && !p.actionHand.includes(c.actionId))
        return 'Aktionskarte nicht auf der Hand';
      if (c.secondActorId !== undefined) {
        if (c.actionId !== 'zweiteBesetzung') return 'Zweiter Schauspieler nur mit Zweite Besetzung';
        if (c.secondActorId === c.actorId) return 'Zweimal derselbe Schauspieler';
        if (!p.hand.includes(c.secondActorId)) return 'Zweiter Schauspieler nicht auf der Hand';
      }
      if (c.actionId === 'zweiteBesetzung' && c.secondActorId === undefined)
        return 'Zweite Besetzung braucht einen zweiten Schauspieler';
      return null;
    }
    case 'uncommit': {
      if (state.phase !== 'commit') return 'Gerade keine Commit-Phase';
      const p = playerOf(state, action.playerId);
      if (!p) return 'Unbekannter Spieler';
      if (!p.commit) return 'Kein Commit vorhanden';
      return null;
    }
    case 'autoCommit': {
      if (state.phase !== 'commit') return 'Gerade keine Commit-Phase';
      const p = playerOf(state, action.playerId);
      if (!p) return 'Unbekannter Spieler';
      if (p.hand.length === 0) return 'Leere Hand';
      return null;
    }
    case 'resolve':
      if (state.phase !== 'commit') return 'Gerade keine Commit-Phase';
      if (!allCommitted(state)) return 'Nicht alle Spieler haben committet';
      return null;
    case 'advance':
      if (state.phase !== 'reveal' && state.phase !== 'aktEnd') return 'Kein Übergang möglich';
      return null;
    case 'mulligan': {
      if (state.phase !== 'aktEnd') return 'Mulligan nur am Akt-Ende';
      const p = playerOf(state, action.playerId);
      if (!p) return 'Unbekannter Spieler';
      if (p.mulliganUsed) return 'Mulligan bereits genutzt';
      if (!p.hand.includes(action.actorId)) return 'Schauspieler nicht auf der Hand';
      const klasse = actorById(cards, action.actorId).klasse;
      if (state.reserve[klasse].length === 0) return 'Keine Ersatzkarte dieser Klasse übrig';
      return null;
    }
    case 'discardAction': {
      if (state.phase !== 'aktEnd') return 'Abwerfen nur am Akt-Ende';
      const p = playerOf(state, action.playerId);
      if (!p) return 'Unbekannter Spieler';
      if (p.actionHand.length <= ACTION_HAND_LIMIT) return 'Handlimit nicht überschritten';
      if (!p.actionHand.includes(action.actionId)) return 'Karte nicht auf der Hand';
      return null;
    }
  }
}

/** Zieht n Aktionskarten (mischt bei Bedarf den Ablagestapel ein) */
function drawActions(state: GameState, player: PlayerState, n: number) {
  for (let i = 0; i < n; i++) {
    if (state.actionDeck.length === 0) {
      if (state.actionDiscard.length === 0) return;
      const [shuffled, rng] = rngShuffle(state.actionDiscard, state.rng);
      state.actionDeck = shuffled;
      state.actionDiscard = [];
      state.rng = rng;
    }
    player.actionHand.push(state.actionDeck.pop()!);
  }
}

function removeOne<T>(arr: T[], value: T) {
  const i = arr.indexOf(value);
  if (i >= 0) arr.splice(i, 1);
}

function applyResolve(state: GameState, cards: CardsData) {
  const resolution = resolveScene(state, cards);
  state.lastResolution = resolution;

  const scene = state.scenes[state.sceneIndex];
  const actionsActive = scene.twist !== 'technikpanne';

  // Applaus & Szenengewinn
  for (const r of resolution.results) {
    const p = playerOf(state, r.playerId)!;
    p.applaus += r.applausGained;
    if (r.placement === 1) p.scenesWon += 1;
  }

  // Karten bewegen + Nachzieheffekte (in Sitzreihenfolge ab Startspieler)
  for (const p of seatOrder(state)) {
    const commit = p.commit!;
    const r = resolution.results.find((res) => res.playerId === p.id)!;
    const deployed = [commit.actorId];
    if (r.actors.length > 1 && commit.secondActorId) deployed.push(commit.secondActorId);

    const probenpause = actionsActive && commit.actionId === 'probenpause';
    for (const actorId of deployed) {
      p.deployedHistory.push(actorId);
      if (!p.usedActorIds.includes(actorId)) p.usedActorIds.push(actorId);
      removeOne(p.hand, actorId);
      if (!(probenpause && actorId === commit.actorId)) p.garderobe.push(actorId);
      else p.hand.push(actorId); // Probenpause: zurück auf die Hand
    }

    if (commit.actionId !== undefined) {
      removeOne(p.actionHand, commit.actionId);
      state.actionDiscard.push(commit.actionId);
    }

    // Nachzieheffekte
    if (actionsActive && commit.actionId === 'websiteHype') drawActions(state, p, 2);
    const specialsActive = !(
      scene.twist === 'stromausfall' &&
      !(actionsActive && commit.actionId === 'technikprobe')
    );
    if (specialsActive) {
      for (const actorId of deployed) {
        if (actorById(cards, actorId).special === 'praktikant') drawActions(state, p, 1);
      }
    }

    p.commit = null;
  }

  state.phase = 'reveal';
}

function enterAktEnd(state: GameState) {
  // Garderobe zurück auf die Hand
  for (const p of state.players) {
    p.hand.push(...p.garderobe);
    p.garderobe = [];
    p.mulliganUsed = false;
  }
  // Nachziehen: Letztplatzierte (niedrigster Applaus) bekommen 1 extra ("Sonderprobe")
  const minApplaus = Math.min(...state.players.map((p) => p.applaus));
  for (const p of seatOrder(state)) {
    drawActions(state, p, p.applaus === minApplaus ? ACT_END_DRAW_LAST : ACT_END_DRAW);
  }
  state.phase = 'aktEnd';
}

function finishGame(state: GameState) {
  const maxApplaus = Math.max(...state.players.map((p) => p.applaus));
  const top = state.players.filter((p) => p.applaus === maxApplaus);
  const maxWon = Math.max(...top.map((p) => p.scenesWon));
  state.winnerIds = top.filter((p) => p.scenesWon === maxWon).map((p) => p.id);
  state.phase = 'gameEnd';
}

/** Wendet eine (validierte) Action an und liefert einen NEUEN Zustand */
export function applyAction(state: GameState, action: GameAction, cards: CardsData): GameState {
  const error = validateAction(state, action, cards);
  if (error) throw new Error(error);

  const s: GameState = structuredClone(state);

  switch (action.type) {
    case 'commit': {
      playerOf(s, action.playerId)!.commit = { ...action.commit, auto: false };
      break;
    }
    case 'uncommit': {
      playerOf(s, action.playerId)!.commit = null;
      break;
    }
    case 'autoCommit': {
      const p = playerOf(s, action.playerId)!;
      p.commit = { actorId: p.hand[0], auto: true };
      break;
    }
    case 'resolve': {
      applyResolve(s, cards);
      break;
    }
    case 'advance': {
      if (s.phase === 'reveal') {
        if (s.sceneIndex === NUM_SCENES - 1) {
          finishGame(s);
        } else if ((s.sceneIndex + 1) % 3 === 0) {
          enterAktEnd(s);
        } else {
          s.sceneIndex += 1;
          s.startSeat = (s.startSeat + 1) % s.players.length;
          s.phase = 'commit';
        }
      } else {
        // aktEnd -> nächste Szene; Handlimit deterministisch durchsetzen
        for (const p of s.players) {
          while (p.actionHand.length > ACTION_HAND_LIMIT) {
            s.actionDiscard.push(p.actionHand.pop()!);
          }
        }
        s.sceneIndex += 1;
        s.startSeat = (s.startSeat + 1) % s.players.length;
        s.phase = 'commit';
      }
      break;
    }
    case 'mulligan': {
      const p = playerOf(s, action.playerId)!;
      const klasse: Klasse = actorById(cards, action.actorId).klasse;
      const pool = s.reserve[klasse];
      const [idx, rng] = rngInt(s.rng, pool.length);
      s.rng = rng;
      const replacement = pool[idx];
      pool[idx] = action.actorId;
      removeOne(p.hand, action.actorId);
      p.hand.push(replacement);
      p.mulliganUsed = true;
      break;
    }
    case 'discardAction': {
      const p = playerOf(s, action.playerId)!;
      removeOne(p.actionHand, action.actionId);
      s.actionDiscard.push(action.actionId);
      break;
    }
  }

  return s;
}
