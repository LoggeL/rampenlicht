import confetti from 'canvas-confetti';
import { DoorOpen, RotateCcw, Trophy } from 'lucide-react';
import { useEffect } from 'react';
import type { GameEndResult, RoomView } from '../../../shared/types';
import { useGame } from '../context/GameContext';
import { socket } from '../lib/socket';

const MEDALS = ['🥇', '🥈', '🥉', '🎗️'];

export function End({ room, result }: { room: RoomView; result: GameEndResult }) {
  const { leaveRoom } = useGame();
  const selfId = room.selfId;
  const won = result.winnerIds.includes(selfId);

  useEffect(() => {
    if (!won) return;
    const shoot = (x: number) =>
      confetti({ particleCount: 60, spread: 70, origin: { x, y: 0.7 }, colors: ['#fde68a', '#fbbf24', '#9f2b2b'] });
    shoot(0.3);
    const t1 = setTimeout(() => shoot(0.7), 400);
    const t2 = setTimeout(() => shoot(0.5), 800);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [won]);

  return (
    <div className="bg-stage flex min-h-dvh flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-sm space-y-5 text-center">
        <div>
          <Trophy size={40} className="mx-auto text-gold-400" />
          <h2 className="font-display mt-2 text-3xl font-bold text-gold-300">
            {won ? 'Standing Ovation!' : 'Vorhang zu!'}
          </h2>
          <p className="mt-1 text-sm text-amber-100/70">
            {result.winnerIds.length > 1
              ? 'Geteilter Sieg!'
              : `${result.placements[0].nickname} gewinnt die Premiere!`}
          </p>
        </div>

        <div className="space-y-2">
          {result.placements.map((p, i) => (
            <div
              key={p.playerId}
              className={`flex items-center gap-3 rounded-lg border px-3 py-2.5 ${
                result.winnerIds.includes(p.playerId)
                  ? 'border-gold-400 bg-buehne-800 animate-spotlight'
                  : 'border-vorhang-500/40 bg-buehne-800/60'
              }`}
            >
              <span className="text-xl">{MEDALS[i] ?? '·'}</span>
              <span className="flex-1 text-left font-semibold text-amber-50">
                {p.nickname}
                {p.playerId === selfId && <span className="text-amber-100/50"> (du)</span>}
              </span>
              <span className="text-sm text-gold-300">👏 {p.applaus}</span>
              <span className="text-xs text-amber-100/50">{p.scenesWon} Szenen</span>
            </div>
          ))}
        </div>

        <div className="space-y-2">
          <button
            onClick={() => socket.emit('rematch')}
            className="w-full rounded-lg bg-vorhang-600 px-4 py-3 font-display text-xl font-bold text-gold-300 shadow-lg transition hover:bg-vorhang-500"
          >
            <RotateCcw size={18} className="mr-1 inline" /> Zugabe! (Revanche)
          </button>
          <button
            onClick={leaveRoom}
            className="mx-auto flex items-center gap-1 text-sm text-amber-100/50 hover:text-red-400"
          >
            <DoorOpen size={14} /> Raum verlassen
          </button>
        </div>
      </div>
    </div>
  );
}
