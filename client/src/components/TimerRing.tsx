import { useEffect, useState } from 'react';

/** Countdown-Ring auf Basis der Server-Deadline */
export function TimerRing({ endsAt, totalSeconds }: { endsAt: number | null; totalSeconds: number }) {
  const [now, setNow] = useState(Date.now());

  useEffect(() => {
    if (!endsAt) return;
    const iv = setInterval(() => setNow(Date.now()), 250);
    return () => clearInterval(iv);
  }, [endsAt]);

  if (!endsAt) return null;
  const remaining = Math.max(0, (endsAt - now) / 1000);
  const frac = Math.min(1, remaining / totalSeconds);
  const r = 15;
  const circ = 2 * Math.PI * r;
  const urgent = remaining <= 10;

  return (
    <div className="relative h-10 w-10">
      <svg viewBox="0 0 36 36" className="h-10 w-10 -rotate-90">
        <circle cx="18" cy="18" r={r} fill="none" stroke="rgba(253,230,138,0.15)" strokeWidth="3" />
        <circle
          cx="18"
          cy="18"
          r={r}
          fill="none"
          stroke={urgent ? '#ef4444' : '#fbbf24'}
          strokeWidth="3"
          strokeDasharray={circ}
          strokeDashoffset={circ * (1 - frac)}
          strokeLinecap="round"
        />
      </svg>
      <span
        className={`absolute inset-0 flex items-center justify-center text-xs font-bold ${
          urgent ? 'text-red-400' : 'text-gold-300'
        }`}
      >
        {Math.ceil(remaining)}
      </span>
    </div>
  );
}
