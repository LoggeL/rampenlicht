// Kartendaten (generiert von scripts/build-cards.ts) + Lookups

import cardsJson from '../../../shared/data/cards.json';
import type { ActionCardDef, ActionId, ActorCard, CardsData } from '../../../shared/engine/cards';

export const cards = cardsJson as CardsData;

const actorMap = new Map<string, ActorCard>(cards.actors.map((a) => [a.id, a]));
const actionMap = new Map<ActionId, ActionCardDef>(cards.actions.map((a) => [a.id, a]));

export function actor(id: string): ActorCard {
  const a = actorMap.get(id);
  if (!a) throw new Error(`Unbekannter Schauspieler: ${id}`);
  return a;
}

export function action(id: ActionId): ActionCardDef {
  const a = actionMap.get(id);
  if (!a) throw new Error(`Unbekannte Aktionskarte: ${id}`);
  return a;
}
