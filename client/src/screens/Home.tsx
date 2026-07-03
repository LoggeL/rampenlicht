import { ChevronDown, Drama, LogIn, Theater } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { AuthPanel } from '../components/AuthPanel';
import { useGame } from '../context/GameContext';
import { getStoredNickname, storeNickname } from '../lib/socket';

export function Home() {
  const { createRoom, joinRoom, connected } = useGame();
  const [nickname, setNickname] = useState(getStoredNickname());
  const params = new URLSearchParams(window.location.search);
  const [code, setCode] = useState(params.get('raum') ?? '');
  const [showRules, setShowRules] = useState(false);

  const valid = nickname.trim().length >= 2;

  const submit = (e: FormEvent, mode: 'create' | 'join') => {
    e.preventDefault();
    if (!valid) return;
    storeNickname(nickname.trim());
    if (mode === 'create') createRoom(nickname.trim());
    else if (code.trim()) joinRoom(code.trim().toUpperCase(), nickname.trim());
  };

  return (
    <div className="bg-stage flex min-h-dvh flex-col items-center justify-center px-4 py-8">
      <div className="w-full max-w-sm">
        <div className="mb-8 text-center">
          <Theater size={48} className="mx-auto mb-2 text-gold-400" />
          <h1 className="font-display text-5xl font-bold tracking-wide text-gold-300">Rampenlicht</h1>
          <p className="mt-2 text-sm text-amber-100/70">
            Das Kartenspiel des Kolpingtheaters Ramsen
            <br />2–4 Spieler · 3 Akte · Wer erntet den meisten Applaus?
          </p>
        </div>

        <form className="space-y-3">
          <input
            value={nickname}
            onChange={(e) => setNickname(e.target.value)}
            maxLength={20}
            placeholder="Dein Name"
            className="w-full rounded-lg border border-vorhang-500/60 bg-buehne-800 px-4 py-3 text-amber-50 placeholder-amber-100/40 focus:border-gold-400 focus:outline-none"
          />
          <button
            onClick={(e) => submit(e, 'create')}
            disabled={!valid || !connected}
            className="w-full rounded-lg bg-vorhang-600 px-4 py-3 font-display text-lg font-bold text-gold-300 shadow-lg transition hover:bg-vorhang-500 disabled:opacity-40"
          >
            🎭 Raum erstellen
          </button>
          <div className="flex gap-2">
            <input
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              maxLength={5}
              placeholder="CODE"
              className="w-28 rounded-lg border border-vorhang-500/60 bg-buehne-800 px-3 py-3 text-center font-mono text-lg tracking-widest text-gold-300 placeholder-amber-100/30 focus:border-gold-400 focus:outline-none"
            />
            <button
              onClick={(e) => submit(e, 'join')}
              disabled={!valid || code.trim().length < 5 || !connected}
              className="flex-1 rounded-lg border border-gold-500/50 bg-buehne-800 px-4 py-3 font-semibold text-gold-300 transition hover:bg-buehne-700 disabled:opacity-40"
            >
              <LogIn size={16} className="mr-1 inline" /> Beitreten
            </button>
          </div>
        </form>

        {!connected && (
          <p className="mt-3 text-center text-xs text-red-400">Verbinde mit dem Server …</p>
        )}

        <button
          onClick={() => setShowRules(!showRules)}
          className="mx-auto mt-6 flex items-center gap-1 text-sm text-amber-100/60 hover:text-gold-300"
        >
          <ChevronDown size={14} className={`transition-transform ${showRules ? 'rotate-180' : ''}`} />
          So wird gespielt
        </button>
        {showRules && (
          <div className="animate-pop mt-3 space-y-2 rounded-lg border border-vorhang-500/40 bg-buehne-800/80 p-4 text-xs leading-relaxed text-amber-100/80">
            <p>
              <Drama size={12} className="mr-1 inline text-gold-400" />
              Du leitest ein Ensemble aus <b>5 echten Mitgliedern</b> des Kolpingtheaters. Über{' '}
              <b>3 Akte mit je 3 Szenen</b> aus echten Stücken schickst du pro Szene verdeckt einen
              Schauspieler auf die Bühne – optional mit einer Aktionskarte.
            </p>
            <p>
              Jede Szene wertet eine Eigenschaft: <b>Bühnenpräsenz</b> ⭐, <b>Improvisation</b> ⚡ oder{' '}
              <b>Charisma</b> ❤️ – plus Twist. Der höchste Wert gewinnt den <b>Applaus</b>.
            </p>
            <p>
              Eingesetzte Schauspieler ruhen bis zum Akt-Ende in der Garderobe. <b>Akt 3 zählt doppelt</b>{' '}
              – und im Finale zählt die Gesamtwertung. Wer am Ende den meisten Applaus hat, gewinnt!
            </p>
          </div>
        )}
        <AuthPanel />
      </div>
    </div>
  );
}
