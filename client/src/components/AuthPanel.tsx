import { BarChart3, LogOut, UserRound } from 'lucide-react';
import { useEffect, useState, type FormEvent } from 'react';
import { fetchStats, getUsername, login, logout, register, type Stats } from '../lib/auth';
import { actor, cards } from '../lib/data';

export function AuthPanel() {
  const [username, setUsername] = useState(getUsername());
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ user: '', pass: '' });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [stats, setStats] = useState<Stats | null>(null);

  useEffect(() => {
    if (username) fetchStats().then(setStats);
  }, [username]);

  const submit = async (e: FormEvent, mode: 'login' | 'register') => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    const fn = mode === 'login' ? login : register;
    const err = await fn(form.user.trim(), form.pass);
    setBusy(false);
    if (err) setError(err);
    else {
      setUsername(getUsername());
      setOpen(false);
    }
  };

  if (username) {
    const favName = (id: string | null) => {
      if (!id) return '–';
      try {
        return actor(id).name;
      } catch {
        return id;
      }
    };
    void cards;
    return (
      <div className="mt-6 rounded-lg border border-vorhang-500/40 bg-buehne-800/60 p-3 text-xs text-amber-100/80">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-1 font-semibold text-gold-300">
            <UserRound size={13} /> {username}
          </span>
          <button
            onClick={() => {
              logout();
              setUsername(null);
              setStats(null);
            }}
            className="flex items-center gap-1 text-amber-100/50 hover:text-red-400"
          >
            <LogOut size={12} /> Abmelden
          </button>
        </div>
        {stats && stats.games > 0 ? (
          <div className="mt-2 grid grid-cols-3 gap-2 text-center">
            <div>
              <p className="text-lg font-bold text-amber-50">{stats.games}</p>
              <p className="text-[10px]">Partien</p>
            </div>
            <div>
              <p className="text-lg font-bold text-gold-300">{stats.wins}</p>
              <p className="text-[10px]">Siege</p>
            </div>
            <div>
              <p className="text-lg font-bold text-amber-50">Ø {stats.avgPlacement ?? '–'}</p>
              <p className="text-[10px]">Platzierung</p>
            </div>
            <div className="col-span-3 text-[10px]">
              👏 {stats.totalApplaus} Applaus gesamt · Lieblingsschauspieler:{' '}
              <b className="text-gold-300">{favName(stats.lieblingsSchauspieler)}</b>
            </div>
          </div>
        ) : (
          <p className="mt-1 flex items-center gap-1 text-[10px] text-amber-100/50">
            <BarChart3 size={11} /> Deine Statistiken erscheinen nach der ersten Partie.
          </p>
        )}
      </div>
    );
  }

  return (
    <div className="mt-6 text-center">
      {!open ? (
        <button onClick={() => setOpen(true)} className="text-xs text-amber-100/50 underline hover:text-gold-300">
          Anmelden für Statistiken (optional)
        </button>
      ) : (
        <form className="animate-pop space-y-2 rounded-lg border border-vorhang-500/40 bg-buehne-800/60 p-3">
          <input
            value={form.user}
            onChange={(e) => setForm({ ...form, user: e.target.value })}
            placeholder="Benutzername"
            className="w-full rounded border border-vorhang-500/60 bg-buehne-900 px-3 py-2 text-sm text-amber-50 placeholder-amber-100/40 focus:border-gold-400 focus:outline-none"
          />
          <input
            type="password"
            value={form.pass}
            onChange={(e) => setForm({ ...form, pass: e.target.value })}
            placeholder="Passwort (min. 6 Zeichen)"
            className="w-full rounded border border-vorhang-500/60 bg-buehne-900 px-3 py-2 text-sm text-amber-50 placeholder-amber-100/40 focus:border-gold-400 focus:outline-none"
          />
          {error && <p className="text-xs text-red-400">{error}</p>}
          <div className="flex gap-2">
            <button
              onClick={(e) => submit(e, 'login')}
              disabled={busy}
              className="flex-1 rounded bg-vorhang-600 px-3 py-1.5 text-sm font-semibold text-gold-300 hover:bg-vorhang-500 disabled:opacity-40"
            >
              Anmelden
            </button>
            <button
              onClick={(e) => submit(e, 'register')}
              disabled={busy}
              className="flex-1 rounded border border-gold-500/50 px-3 py-1.5 text-sm text-gold-300 hover:bg-buehne-700 disabled:opacity-40"
            >
              Registrieren
            </button>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="text-[10px] text-amber-100/40 hover:text-amber-100/70"
          >
            Abbrechen
          </button>
        </form>
      )}
    </div>
  );
}
