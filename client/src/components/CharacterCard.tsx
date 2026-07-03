import { Heart, Sparkles, Star, Zap } from 'lucide-react';
import type { StatKey } from '../../../shared/engine/cards';
import { KLASSE_NAMES, SPECIAL_INFO } from '../../../shared/engine/cards';
import { actor } from '../lib/data';

const KLASSE_STYLE = {
  star: 'border-gold-400 shadow-[0_0_12px_rgba(251,191,36,0.25)]',
  stamm: 'border-slate-400/70',
  newcomer: 'border-amber-700/70',
} as const;

const KLASSE_BADGE = {
  star: 'bg-gold-400 text-buehne-950',
  stamm: 'bg-slate-400 text-buehne-950',
  newcomer: 'bg-amber-700 text-amber-50',
} as const;

interface Props {
  actorId: string;
  highlightStat?: StatKey | 'all' | null;
  selected?: boolean;
  dimmed?: boolean;
  small?: boolean;
  freshAvailable?: boolean; // Frisches Gesicht noch nicht verbraucht
  onClick?: () => void;
}

export function CharacterCard({
  actorId,
  highlightStat,
  selected,
  dimmed,
  small,
  freshAvailable = true,
  onClick,
}: Props) {
  const a = actor(actorId);
  const stats: { key: StatKey; icon: typeof Star; value: number }[] = [
    { key: 'bp', icon: Star, value: a.bp },
    { key: 'im', icon: Zap, value: a.im },
    { key: 'ch', icon: Heart, value: a.ch },
  ];
  const special = a.special ? SPECIAL_INFO[a.special] : null;
  const specialInactive = a.special === 'frischesGesicht' && !freshAvailable;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={`relative shrink-0 overflow-hidden rounded-xl border-2 bg-buehne-800 text-left transition-transform ${
        KLASSE_STYLE[a.klasse]
      } ${selected ? 'ring-3 ring-gold-300 -translate-y-2' : ''} ${
        dimmed ? 'opacity-40 grayscale' : ''
      } ${onClick ? 'cursor-pointer hover:-translate-y-1' : ''} ${
        small ? 'w-24' : 'w-36 sm:w-40'
      }`}
    >
      <div className="relative">
        <img
          src={a.photo}
          alt={a.name}
          draggable={false}
          className={`w-full object-cover ${small ? 'h-20' : 'h-32 sm:h-36'}`}
        />
        <div className="absolute inset-0 bg-gradient-to-t from-buehne-800 via-transparent to-transparent" />
        <span
          className={`absolute top-1 left-1 rounded px-1 py-0.5 text-[9px] font-bold uppercase tracking-wide ${KLASSE_BADGE[a.klasse]}`}
        >
          {KLASSE_NAMES[a.klasse]}
        </span>
        <span className="absolute top-1 right-1 rounded bg-buehne-950/80 px-1 py-0.5 text-[10px] font-semibold text-gold-300">
          ★ {a.e}
        </span>
      </div>
      <div className={`px-2 pb-2 ${small ? 'pt-0.5' : 'pt-1'}`}>
        <p className={`font-display leading-tight font-bold text-gold-300 ${small ? 'text-xs' : 'text-sm'}`}>
          {a.name}
        </p>
        {!small && (
          <p className="truncate text-[10px] text-amber-100/60 italic" title={a.subtitle}>
            {a.subtitle}
          </p>
        )}
        <div className={`mt-1 flex gap-1 ${small ? 'text-[9px]' : 'text-[11px]'}`}>
          {stats.map(({ key, icon: Icon, value }) => {
            const hot = highlightStat === key || highlightStat === 'all';
            return (
              <span
                key={key}
                className={`flex items-center gap-0.5 rounded px-1 py-0.5 font-semibold ${
                  hot ? 'bg-gold-400 text-buehne-950' : 'bg-buehne-950/70 text-amber-100/80'
                }`}
              >
                <Icon size={small ? 8 : 10} /> {value}
              </span>
            );
          })}
        </div>
        {!small && special && (
          <p
            className={`mt-1 line-clamp-2 flex items-start gap-0.5 text-[9px] leading-tight ${
              specialInactive ? 'text-amber-100/30 line-through' : 'text-amber-100/70'
            }`}
            title={special.description}
          >
            <Sparkles size={9} className="mt-px shrink-0 text-gold-400" />
            <span>
              <b>{special.name}:</b> {special.description}
            </span>
          </p>
        )}
      </div>
    </button>
  );
}
