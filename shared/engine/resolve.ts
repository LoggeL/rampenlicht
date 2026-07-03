// Szenen-Resolution: reine, deterministische Pipeline
// Basis → Twist → Spezialität → Aktionskarte → Gegner-Debuffs → Vergleich

import type { ActionId, ActorCard, CardsData, SceneCard, StatKey } from './cards';
import { APPLAUS_TABLE, FINAL_ACT_MULTIPLIER } from './constants';
import {
  actorById,
  currentAct,
  type ActorResult,
  type GameState,
  type PlayerSceneResult,
  type PlayerState,
  type SceneResolution,
} from './state';

function baseValue(actor: ActorCard, stat: StatKey | 'all'): number {
  if (stat === 'all') return actor.bp + actor.im + actor.ch;
  return actor[stat];
}

/** Sitzreihenfolge ab Startspieler (für deterministische Tiebreaks) */
export function seatOrder(state: GameState): PlayerState[] {
  const n = state.players.length;
  const bySeat = [...state.players].sort((a, b) => a.seat - b.seat);
  const order: PlayerState[] = [];
  for (let i = 0; i < n; i++) order.push(bySeat[(state.startSeat + i) % n]);
  return order;
}

interface CommitCtx {
  player: PlayerState;
  actionId: ActionId | null;
  actionActive: boolean; // false bei technikpanne
  twistActive: boolean; // false bei aktiver Technikprobe
  specialsActive: boolean; // false bei stromausfall (sofern Twist greift)
  actorIds: string[];
  seatRank: number; // Position ab Startspieler
}

export function resolveScene(state: GameState, cards: CardsData): SceneResolution {
  const scene: SceneCard = state.scenes[state.sceneIndex];
  const twist = scene.twist;
  const actionsActive = twist !== 'technikpanne';

  const order = seatOrder(state);
  const ctxs: CommitCtx[] = order.map((player, seatRank) => {
    const commit = player.commit;
    if (!commit) throw new Error(`Spieler ${player.id} hat kein Commit`);
    const actionId = commit.actionId ?? null;
    const actionActive = actionsActive && actionId !== null;
    const technikprobe = actionActive && actionId === 'technikprobe';
    const twistActive = !technikprobe;
    const specialsActive = !(twist === 'stromausfall' && twistActive);
    const actorIds = [commit.actorId];
    if (actionActive && actionId === 'zweiteBesetzung' && commit.secondActorId) {
      actorIds.push(commit.secondActorId);
    }
    return { player, actionId, actionActive, twistActive, specialsActive, actorIds, seatRank };
  });

  // Gegner-Debuffs vorab einsammeln (alle additiv, reihenfolgeunabhängig)
  // 1) Düsterwald & Lichtausfall: -1/-2 auf alle gegnerischen Schauspieler
  // 2) Textblackout: -3 auf den erfahrensten gegnerischen Schauspieler
  const flatDebuff = new Map<string, number>(); // playerId -> Summe
  const targetedDebuff = new Map<string, number>(); // `${playerId}:${actorId}` -> Summe
  for (const ctx of ctxs) {
    const others = ctxs.filter((c) => c.player.id !== ctx.player.id);
    // Düsterwald (Spezialität des eingesetzten Schauspielers)
    if (ctx.specialsActive) {
      for (const actorId of ctx.actorIds) {
        if (actorById(cards, actorId).special === 'duesterwald') {
          for (const o of others) flatDebuff.set(o.player.id, (flatDebuff.get(o.player.id) ?? 0) - 1);
        }
      }
    }
    if (ctx.actionActive && ctx.actionId === 'lichtausfall') {
      for (const o of others) flatDebuff.set(o.player.id, (flatDebuff.get(o.player.id) ?? 0) - 2);
    }
    if (ctx.actionActive && ctx.actionId === 'textblackout') {
      // Ziel: gegnerischer Schauspieler mit höchster Erfahrung;
      // Gleichstand: frühere Sitzposition ab Startspieler, dann erster Slot
      let target: { key: string; e: number; seatRank: number } | null = null;
      for (const o of others) {
        for (const actorId of o.actorIds) {
          const e = actorById(cards, actorId).e;
          if (!target || e > target.e || (e === target.e && o.seatRank < target.seatRank)) {
            target = { key: `${o.player.id}:${actorId}`, e, seatRank: o.seatRank };
          }
        }
      }
      if (target) targetedDebuff.set(target.key, (targetedDebuff.get(target.key) ?? 0) - 3);
    }
  }

  // Höchster Basiswert auf der Bühne (für Kostümwechsel)
  let stageMax = 0;
  for (const ctx of ctxs) {
    for (const actorId of ctx.actorIds) {
      stageMax = Math.max(stageMax, baseValue(actorById(cards, actorId), scene.stat));
    }
  }

  const results: PlayerSceneResult[] = ctxs.map((ctx) => {
    const actors: ActorResult[] = ctx.actorIds.map((actorId) => {
      const actor = actorById(cards, actorId);
      const base = baseValue(actor, scene.stat);

      // Twist
      let twistDelta = 0;
      if (ctx.twistActive) {
        if (twist === 'openAir' && (scene.stat === 'bp' || scene.stat === 'all')) twistDelta -= 1;
        if (twist === 'lampenfieber' && actor.e <= 3) twistDelta += 2;
        if (twist === 'publikumsliebling') twistDelta += Math.floor(actor.ch / 2);
        // Hauptrollen-Routine ignoriert negative Twists
        if (twistDelta < 0 && ctx.specialsActive && actor.special === 'routine') twistDelta = 0;
      }

      // Spezialität
      let specialDelta = 0;
      if (ctx.specialsActive) {
        switch (actor.special) {
          case 'frischesGesicht':
            if (!ctx.player.usedActorIds.includes(actorId)) specialDelta += 3;
            break;
          case 'prinzessin':
            if (scene.stat === 'ch' || scene.stat === 'all') specialDelta += 2;
            break;
          case 'graf':
            if (scene.stat === 'bp' || scene.stat === 'all') specialDelta += 2;
            break;
          case 'urgestein':
            specialDelta += ctx.player.garderobe.length;
            break;
        }
      }

      // Aktionskarte (Selbst-Buffs)
      let actionDelta = 0;
      if (ctx.actionActive) {
        switch (ctx.actionId) {
          case 'souffleuse':
            actionDelta += 2;
            break;
          case 'regieanweisung':
            actionDelta += scene.stat === 'all' ? 3 : 1;
            break;
          case 'tontechnik':
            if (scene.stat === 'ch' || scene.stat === 'all') actionDelta += 3;
            break;
          case 'pyrotechnik':
            if (scene.stat === 'bp' || scene.stat === 'all') actionDelta += 3;
            break;
          case 'kostuemwechsel':
            actionDelta += Math.max(0, stageMax - base);
            break;
        }
      }

      const debuffDelta =
        (flatDebuff.get(ctx.player.id) ?? 0) +
        (targetedDebuff.get(`${ctx.player.id}:${actorId}`) ?? 0);

      const total = Math.max(0, base + twistDelta + specialDelta + actionDelta + debuffDelta);
      return { actorId, base, twistDelta, specialDelta, actionDelta, debuffDelta, total };
    });

    // Zweite Besetzung: der bessere Wert zählt (Gleichstand: erster Slot)
    let chosen = actors[0];
    for (const a of actors) if (a.total > chosen.total) chosen = a;

    return {
      playerId: ctx.player.id,
      actionId: ctx.actionId,
      actionBlocked: ctx.actionId !== null && !ctx.actionActive,
      actors,
      chosenActorId: chosen.actorId,
      value: chosen.total,
      placement: 0,
      applausGained: 0,
      bonuses: [],
    };
  });

  // Platzierung: Wert desc, Tiebreak Erfahrung desc, dann Sitzreihenfolge ab Startspieler
  const seatRankOf = new Map(ctxs.map((c) => [c.player.id, c.seatRank]));
  const ranked = [...results].sort((a, b) => {
    if (b.value !== a.value) return b.value - a.value;
    const ea = actorById(cards, a.chosenActorId).e;
    const eb = actorById(cards, b.chosenActorId).e;
    if (eb !== ea) return eb - ea;
    return seatRankOf.get(a.playerId)! - seatRankOf.get(b.playerId)!;
  });
  ranked.forEach((r, i) => (r.placement = i + 1));

  const winner = ranked[0];
  const actMultiplier = currentAct(state.sceneIndex) === 3 ? FINAL_ACT_MULTIPLIER : 1;
  const table = APPLAUS_TABLE[state.players.length];

  for (const r of ranked) {
    let gained = table[r.placement - 1] ?? 0;
    if (r.placement === 1) {
      if (scene.twist === 'premiere') {
        r.bonuses.push({ source: 'Premiere', amount: 1 });
        gained += 1;
      }
      const chosenActor = actorById(cards, r.chosenActorId);
      const ctx = ctxs.find((c) => c.player.id === r.playerId)!;
      if (ctx.specialsActive && chosenActor.special === 'regie') {
        r.bonuses.push({ source: 'Regie', amount: 1 });
        gained += 1;
      }
      if (chosenActor.klasse === 'newcomer') {
        r.bonuses.push({ source: 'Kritikerlob', amount: 1 });
        gained += 1;
      }
    }
    const ctx = ctxs.find((c) => c.player.id === r.playerId)!;
    if (ctx.actionActive && ctx.actionId === 'claqueure') {
      r.bonuses.push({ source: 'Claqueure', amount: 1 });
      gained += 1;
    }
    r.applausGained = gained * actMultiplier;
  }

  return {
    sceneIndex: state.sceneIndex,
    results,
    winnerId: winner.playerId,
    actMultiplier,
  };
}
