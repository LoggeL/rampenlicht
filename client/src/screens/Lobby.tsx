import { Check, Copy, Crown, DoorOpen, Share2, Wifi, WifiOff } from 'lucide-react';
import { useState } from 'react';
import { MIN_PLAYERS } from '../../../shared/engine/constants';
import type { RoomView } from '../../../shared/types';
import { useGame } from '../context/GameContext';
import { socket } from '../lib/socket';

export function Lobby({ room, selfId }: { room: RoomView; selfId: string | null }) {
  const { leaveRoom } = useGame();
  const [copied, setCopied] = useState(false);

  const self = room.players.find((p) => p.id === selfId);
  const isHost = self?.isHost ?? false;
  const othersReady = room.players.filter((p) => !p.isHost).every((p) => p.ready);
  const canStart = isHost && room.players.length >= MIN_PLAYERS && othersReady;

  const shareUrl = `${window.location.origin}/?raum=${room.code}`;

  const share = async () => {
    if (navigator.share) {
      try {
        await navigator.share({ title: 'Rampenlicht', text: `Spiel mit im Raum ${room.code}!`, url: shareUrl });
        return;
      } catch {
        /* abgebrochen */
      }
    }
    await navigator.clipboard.writeText(shareUrl);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="bg-stage flex min-h-dvh flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-sm space-y-5">
        <div className="text-center">
          <p className="text-sm text-amber-100/60">Raum-Code</p>
          <p className="font-display text-6xl font-bold tracking-[0.2em] text-gold-300">{room.code}</p>
          <div className="mt-2 flex justify-center gap-2">
            <button
              onClick={share}
              className="flex items-center gap-1 rounded-lg border border-gold-500/50 px-3 py-1.5 text-sm text-gold-300 hover:bg-buehne-800"
            >
              {copied ? <Check size={14} /> : 'share' in navigator ? <Share2 size={14} /> : <Copy size={14} />}
              {copied ? 'Kopiert!' : 'Einladen'}
            </button>
          </div>
        </div>

        <div className="space-y-2">
          {room.players.map((p) => (
            <div
              key={p.id}
              className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 ${
                p.id === selfId ? 'border-gold-500/60 bg-buehne-800' : 'border-vorhang-500/40 bg-buehne-800/60'
              }`}
            >
              {p.isHost && <Crown size={16} className="text-gold-400" />}
              <span className="flex-1 font-semibold text-amber-50">
                {p.nickname}
                {p.id === selfId && <span className="text-amber-100/50"> (du)</span>}
              </span>
              {p.connected ? (
                <Wifi size={14} className="text-emerald-500" />
              ) : (
                <WifiOff size={14} className="text-red-400" />
              )}
              {!p.isHost &&
                (p.ready ? (
                  <span className="rounded bg-emerald-700/60 px-2 py-0.5 text-xs text-emerald-100">Bereit</span>
                ) : (
                  <span className="rounded bg-buehne-950/60 px-2 py-0.5 text-xs text-amber-100/50">Wartet</span>
                ))}
            </div>
          ))}
          {Array.from({ length: Math.max(0, MIN_PLAYERS - room.players.length) }).map((_, i) => (
            <div
              key={i}
              className="rounded-lg border border-dashed border-vorhang-500/30 px-3 py-2.5 text-center text-sm text-amber-100/40"
            >
              Warte auf Mitspieler …
            </div>
          ))}
        </div>

        {isHost ? (
          <button
            onClick={() => socket.emit('startGame')}
            disabled={!canStart}
            className="w-full rounded-lg bg-vorhang-600 px-4 py-3 font-display text-xl font-bold text-gold-300 shadow-lg transition hover:bg-vorhang-500 disabled:opacity-40"
          >
            🎬 Vorhang auf!
          </button>
        ) : (
          <button
            onClick={() => socket.emit('setReady', !self?.ready)}
            className={`w-full rounded-lg px-4 py-3 font-display text-xl font-bold shadow-lg transition ${
              self?.ready
                ? 'bg-emerald-800 text-emerald-100 hover:bg-emerald-700'
                : 'bg-vorhang-600 text-gold-300 hover:bg-vorhang-500'
            }`}
          >
            {self?.ready ? '✓ Bereit!' : 'Bereit?'}
          </button>
        )}
        {isHost && !canStart && room.players.length >= MIN_PLAYERS && (
          <p className="text-center text-xs text-amber-100/50">Warte, bis alle bereit sind …</p>
        )}

        <button
          onClick={leaveRoom}
          className="mx-auto flex items-center gap-1 text-sm text-amber-100/50 hover:text-red-400"
        >
          <DoorOpen size={14} /> Raum verlassen
        </button>
      </div>
    </div>
  );
}
