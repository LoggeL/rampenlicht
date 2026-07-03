import { Check, Clock, Hourglass, RefreshCw, Trophy, WifiOff, X } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import type { ActionId } from '../../../shared/engine/cards';
import { STAT_NAMES, TWIST_INFO } from '../../../shared/engine/cards';
import {
  ACTION_HAND_LIMIT,
  AKT_END_SECONDS,
  COMMIT_SECONDS,
  REVEAL_SECONDS,
} from '../../../shared/engine/constants';
import type { PlayerSceneResult } from '../../../shared/engine/state';
import type { EmoteId, RoomView } from '../../../shared/types';
import { ActionCard } from '../components/ActionCard';
import { CharacterCard } from '../components/CharacterCard';
import { SceneBanner } from '../components/SceneBanner';
import { TimerRing } from '../components/TimerRing';
import { useGame, type FloatingEmote } from '../context/GameContext';
import { actor } from '../lib/data';
import { socket } from '../lib/socket';

const EMOTE_EMOJI: Record<EmoteId, string> = {
  applaus: '👏',
  bravo: '🎉',
  lach: '😂',
  schock: '😱',
  rose: '🌹',
  tomate: '🍅',
};

function EmoteOverlay({ emotes, playerId }: { emotes: FloatingEmote[]; playerId: string }) {
  return (
    <div className="pointer-events-none absolute -top-2 left-1/2 z-20">
      {emotes
        .filter((e) => e.playerId === playerId)
        .map((e) => (
          <span key={e.id} className="animate-emote absolute text-2xl">
            {EMOTE_EMOJI[e.emote]}
          </span>
        ))}
    </div>
  );
}

function OpponentBar({ room, emotes }: { room: RoomView; emotes: FloatingEmote[] }) {
  const game = room.game!;
  return (
    <div className="flex justify-center gap-2">
      {game.opponents.map((o) => {
        const lobby = room.players.find((p) => p.id === o.id);
        return (
          <div
            key={o.id}
            className="relative flex-1 rounded-lg border border-vorhang-500/40 bg-buehne-800/80 px-2 py-1.5 text-center max-w-40"
          >
            <EmoteOverlay emotes={emotes} playerId={o.id} />
            <p className="flex items-center justify-center gap-1 truncate text-xs font-semibold text-amber-50">
              {lobby && !lobby.connected && <WifiOff size={11} className="text-red-400" />}
              {o.nickname}
            </p>
            <p className="text-[11px] text-gold-300">
              👏 {o.applaus} · 🃏 {o.handCount}
            </p>
            {game.phase === 'commit' &&
              (o.committed ? (
                <span className="mt-0.5 inline-flex items-center gap-0.5 rounded bg-emerald-800/70 px-1.5 text-[10px] text-emerald-100">
                  <Check size={10} /> bereit
                </span>
              ) : (
                <span className="mt-0.5 inline-flex items-center gap-0.5 rounded bg-buehne-950/60 px-1.5 text-[10px] text-amber-100/50">
                  <Hourglass size={10} /> überlegt
                </span>
              ))}
          </div>
        );
      })}
    </div>
  );
}

/** Aufschlüsselung eines Spieler-Ergebnisses im Reveal */
function ResultCard({
  result,
  nickname,
  isSelf,
  statLabel,
  revealed,
}: {
  result: PlayerSceneResult;
  nickname: string;
  isSelf: boolean;
  statLabel: string;
  revealed: boolean;
}) {
  const won = result.placement === 1;
  const parts = useMemo(() => {
    const chosen = result.actors.find((a) => a.actorId === result.chosenActorId)!;
    const rows: { label: string; value: number }[] = [{ label: statLabel, value: chosen.base }];
    if (chosen.twistDelta !== 0) rows.push({ label: 'Twist', value: chosen.twistDelta });
    if (chosen.specialDelta !== 0) rows.push({ label: 'Spezialität', value: chosen.specialDelta });
    if (chosen.actionDelta !== 0) rows.push({ label: 'Aktion', value: chosen.actionDelta });
    if (chosen.debuffDelta !== 0) rows.push({ label: 'Gegner', value: chosen.debuffDelta });
    return rows;
  }, [result, statLabel]);

  if (!revealed) {
    return (
      <div className="flex w-32 flex-col items-center gap-1 rounded-xl border border-vorhang-500/40 bg-buehne-800 p-2 sm:w-36">
        <p className="truncate text-xs font-semibold text-amber-100/70">{nickname}</p>
        <div className="flex h-36 w-full items-center justify-center rounded-lg bg-gradient-to-br from-vorhang-600 to-buehne-700">
          <span className="font-display text-3xl text-gold-400/60">🎭</span>
        </div>
      </div>
    );
  }

  return (
    <div
      className={`animate-flip-in flex w-32 flex-col items-center gap-1 rounded-xl border p-2 sm:w-36 ${
        won ? 'border-gold-400 bg-buehne-800 animate-spotlight' : 'border-vorhang-500/40 bg-buehne-800'
      }`}
    >
      <p className={`flex items-center gap-1 truncate text-xs font-semibold ${won ? 'text-gold-300' : 'text-amber-100/70'}`}>
        {won && <Trophy size={11} />}
        {nickname}
        {isSelf && ' (du)'}
      </p>
      <div className="flex gap-1">
        {result.actors.map((a) => (
          <CharacterCard
            key={a.actorId}
            actorId={a.actorId}
            small
            dimmed={a.actorId !== result.chosenActorId && result.actors.length > 1}
          />
        ))}
      </div>
      {result.actionId && (
        <div className={result.actionBlocked ? 'opacity-40' : ''}>
          <ActionCard actionId={result.actionId} small />
          {result.actionBlocked && <p className="text-center text-[9px] text-red-400">Technikpanne!</p>}
        </div>
      )}
      <div className="w-full space-y-0.5 text-[10px] text-amber-100/80">
        {parts.map((p, i) => (
          <div key={i} className="flex justify-between">
            <span>{p.label}</span>
            <span className={p.value < 0 ? 'text-red-400' : i === 0 ? '' : 'text-emerald-400'}>
              {i === 0 ? p.value : p.value > 0 ? `+${p.value}` : p.value}
            </span>
          </div>
        ))}
        <div className="flex justify-between border-t border-vorhang-500/40 pt-0.5 font-bold text-amber-50">
          <span>Gesamt</span>
          <span>{result.value}</span>
        </div>
        <div className="flex justify-between font-bold text-gold-300">
          <span>Applaus</span>
          <span>+{result.applausGained}</span>
        </div>
        {result.bonuses.map((b, i) => (
          <p key={i} className="text-right text-[9px] text-gold-400/80">
            {b.source} +{b.amount}
          </p>
        ))}
      </div>
    </div>
  );
}

function RevealPanel({ room }: { room: RoomView }) {
  const game = room.game!;
  const res = game.lastResolution!;
  const [revealCount, setRevealCount] = useState(0);

  useEffect(() => {
    setRevealCount(0);
    const timers = res.results.map((_, i) => setTimeout(() => setRevealCount(i + 1), 400 + i * 700));
    return () => timers.forEach(clearTimeout);
  }, [res.sceneIndex, res.results]);

  const scene = game.scene;
  const statLabel = scene.stat === 'all' ? 'Gesamt' : STAT_NAMES[scene.stat];

  const nickOf = (id: string) =>
    id === game.self.id ? game.self.nickname : game.opponents.find((o) => o.id === id)?.nickname ?? '?';

  return (
    <div className="flex flex-wrap items-start justify-center gap-2">
      {res.results.map((r, i) => (
        <ResultCard
          key={r.playerId}
          result={r}
          nickname={nickOf(r.playerId)}
          isSelf={r.playerId === game.self.id}
          statLabel={statLabel}
          revealed={i < revealCount}
        />
      ))}
      {res.actMultiplier > 1 && revealCount >= res.results.length && (
        <p className="w-full animate-pop text-center text-sm font-bold text-gold-300">
          🔥 Akt 3: Applaus zählt doppelt!
        </p>
      )}
    </div>
  );
}

function AktEndPanel({ room }: { room: RoomView }) {
  const game = room.game!;
  const akt = Math.floor(game.sceneIndex / 3) + 1;
  const overLimit = game.self.actionHand.length - ACTION_HAND_LIMIT;

  return (
    <div className="space-y-3 rounded-xl border border-gold-500/40 bg-buehne-800/90 p-4">
      <h3 className="font-display text-center text-xl font-bold text-gold-300">Akt {akt} ist vorbei!</h3>
      <p className="text-center text-xs text-amber-100/70">
        Alle Schauspieler kehren aus der Garderobe zurück. Neue Aktionskarten wurden verteilt.
        {!game.self.mulliganUsed && ' Du darfst 1 Schauspieler austauschen (zufälliger Ersatz derselben Klasse).'}
      </p>
      {!game.self.mulliganUsed && (
        <div className="flex justify-center gap-2 overflow-x-auto pb-1">
          {game.self.hand.map((id) => (
            <div key={id} className="flex flex-col items-center gap-1">
              <CharacterCard actorId={id} small freshAvailable={!game.self.usedActorIds.includes(id)} />
              <button
                onClick={() => socket.emit('mulligan', id)}
                className="flex items-center gap-0.5 rounded bg-vorhang-600 px-1.5 py-0.5 text-[10px] text-gold-300 hover:bg-vorhang-500"
              >
                <RefreshCw size={9} /> Tauschen
              </button>
            </div>
          ))}
        </div>
      )}
      {overLimit > 0 && (
        <div>
          <p className="mb-1 text-center text-xs font-semibold text-red-400">
            Handlimit! Wirf {overLimit} Aktionskarte{overLimit > 1 ? 'n' : ''} ab:
          </p>
          <div className="flex justify-center gap-2 overflow-x-auto">
            {game.self.actionHand.map((id, i) => (
              <div key={`${id}-${i}`} className="flex flex-col items-center gap-1">
                <ActionCard actionId={id} small />
                <button
                  onClick={() => socket.emit('discardAction', id)}
                  className="rounded bg-buehne-950 px-1.5 py-0.5 text-[10px] text-red-400 hover:bg-red-950"
                >
                  <X size={9} className="inline" /> Abwerfen
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export function Game({ room }: { room: RoomView }) {
  const { emotes } = useGame();
  const game = room.game!;
  const [selectedActor, setSelectedActor] = useState<string | null>(null);
  const [selectedAction, setSelectedAction] = useState<ActionId | null>(null);
  const [selectedSecond, setSelectedSecond] = useState<string | null>(null);

  // Auswahl zurücksetzen, wenn eine neue Szene beginnt
  useEffect(() => {
    setSelectedActor(null);
    setSelectedAction(null);
    setSelectedSecond(null);
  }, [game.sceneIndex, game.phase]);

  const committed = game.self.commit !== null;
  const needsSecond = selectedAction === 'zweiteBesetzung';
  const canCommit =
    game.phase === 'commit' && !committed && selectedActor !== null && (!needsSecond || selectedSecond !== null);

  const doCommit = () => {
    if (!canCommit || !selectedActor) return;
    socket.emit('commit', {
      actorId: selectedActor,
      ...(selectedAction ? { actionId: selectedAction } : {}),
      ...(needsSecond && selectedSecond ? { secondActorId: selectedSecond } : {}),
    });
  };

  const phaseSeconds =
    game.phase === 'commit' ? COMMIT_SECONDS : game.phase === 'reveal' ? REVEAL_SECONDS : AKT_END_SECONDS;

  const twist = TWIST_INFO[game.scene.twist];

  return (
    <div className="bg-stage flex min-h-dvh flex-col gap-2 px-2 py-2 sm:px-4">
      {/* Kopfzeile: Gegner + Timer */}
      <div className="flex items-start gap-2">
        <div className="flex-1">
          <OpponentBar room={room} emotes={emotes} />
        </div>
        <TimerRing endsAt={room.phaseEndsAt} totalSeconds={phaseSeconds} />
      </div>

      {/* Bühne */}
      <SceneBanner scene={game.scene} sceneIndex={game.sceneIndex} />

      <div className="flex flex-1 flex-col items-center justify-center gap-2 py-1">
        {game.phase === 'reveal' && game.lastResolution ? (
          <RevealPanel room={room} />
        ) : game.phase === 'aktEnd' ? (
          <AktEndPanel room={room} />
        ) : committed ? (
          <div className="flex flex-col items-center gap-2 rounded-xl border border-emerald-700/50 bg-buehne-800/80 px-6 py-4">
            <Check size={24} className="text-emerald-400" />
            <p className="text-sm text-amber-100/80">Dein Auftritt steht!</p>
            <p className="text-xs text-amber-100/50">Warte auf die anderen …</p>
            <button
              onClick={() => socket.emit('uncommit')}
              className="text-xs text-gold-300 underline hover:text-gold-400"
            >
              Auswahl ändern
            </button>
          </div>
        ) : (
          <div className="flex flex-col items-center gap-1 text-center">
            <Clock size={20} className="text-gold-400/70" />
            <p className="text-sm text-amber-100/70">
              Wähle unten {needsSecond ? 'zwei Schauspieler' : 'einen Schauspieler'}
              {selectedAction ? '' : ' – optional mit Aktionskarte'}
            </p>
            {twist.name && <p className="text-xs text-amber-200/60">⚡ Achtung: {twist.description}</p>}
          </div>
        )}
      </div>

      {/* Eigene Leiste */}
      <div className="relative space-y-1.5 rounded-t-xl border-t border-vorhang-500/40 bg-buehne-900/95 px-1 pt-2 pb-2">
        <EmoteOverlay emotes={emotes} playerId={game.self.id} />
        <div className="flex items-center justify-between px-1">
          <p className="text-xs font-semibold text-amber-50">
            {game.self.nickname} · <span className="text-gold-300">👏 {game.self.applaus}</span>
          </p>
          <div className="flex gap-1">
            {(Object.keys(EMOTE_EMOJI) as EmoteId[]).map((e) => (
              <button
                key={e}
                onClick={() => socket.emit('sendEmote', e)}
                className="rounded px-1 text-sm transition hover:scale-125"
                title={e}
              >
                {EMOTE_EMOJI[e]}
              </button>
            ))}
          </div>
        </div>

        {game.phase === 'commit' && !committed && (
          <>
            {/* Aktionskarten */}
            {game.self.actionHand.length > 0 && (
              <div className="flex gap-1.5 overflow-x-auto px-1 pb-1">
                {game.self.actionHand.map((id, i) => (
                  <ActionCard
                    key={`${id}-${i}`}
                    actionId={id}
                    small
                    selected={selectedAction === id}
                    onClick={() => {
                      setSelectedAction(selectedAction === id ? null : id);
                      setSelectedSecond(null);
                    }}
                  />
                ))}
              </div>
            )}
            {/* Schauspieler */}
            <div className="flex gap-2 overflow-x-auto px-1 pb-1">
              {game.self.hand.map((id) => (
                <CharacterCard
                  key={id}
                  actorId={id}
                  highlightStat={game.scene.stat}
                  selected={selectedActor === id || selectedSecond === id}
                  freshAvailable={!game.self.usedActorIds.includes(id)}
                  onClick={() => {
                    if (selectedActor === id) {
                      setSelectedActor(null);
                    } else if (selectedSecond === id) {
                      setSelectedSecond(null);
                    } else if (selectedActor === null) {
                      setSelectedActor(id);
                    } else if (needsSecond && selectedSecond === null) {
                      setSelectedSecond(id);
                    } else {
                      setSelectedActor(id);
                      setSelectedSecond(null);
                    }
                  }}
                />
              ))}
            </div>
            <button
              onClick={doCommit}
              disabled={!canCommit}
              className="w-full rounded-lg bg-vorhang-600 py-2.5 font-display text-lg font-bold text-gold-300 shadow-lg transition hover:bg-vorhang-500 disabled:opacity-40"
            >
              🎭 Auftritt!
              {selectedActor && ` – ${actor(selectedActor).name}`}
              {needsSecond && selectedSecond && ` & ${actor(selectedSecond).name}`}
            </button>
          </>
        )}

        {/* Garderobe */}
        {game.self.garderobe.length > 0 && game.phase !== 'aktEnd' && (
          <p className="px-1 text-[10px] text-amber-100/40">
            Garderobe: {game.self.garderobe.map((id) => actor(id).name).join(', ')}
          </p>
        )}
      </div>
    </div>
  );
}
