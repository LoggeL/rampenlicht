import {
  BookOpen,
  Circle,
  CircleSlash,
  Coffee,
  Flame,
  Globe,
  HandMetal,
  Headphones,
  LightbulbOff,
  Megaphone,
  Shirt,
  Users,
  Wrench,
  type LucideIcon,
} from 'lucide-react';
import type { ActionId } from '../../../shared/engine/cards';
import { action } from '../lib/data';

const ICONS: Record<string, LucideIcon> = {
  BookOpen,
  Megaphone,
  LightbulbOff,
  Headphones,
  Flame,
  Wrench,
  Shirt,
  CircleSlash,
  Users,
  Coffee,
  HandMetal,
  Globe,
};

interface Props {
  actionId: ActionId;
  selected?: boolean;
  dimmed?: boolean;
  small?: boolean;
  onClick?: () => void;
}

export function ActionCard({ actionId, selected, dimmed, small, onClick }: Props) {
  const def = action(actionId);
  const Icon = ICONS[def.icon] ?? Circle;

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={`relative shrink-0 overflow-hidden rounded-lg border text-left transition-transform ${
        selected
          ? 'border-gold-300 ring-2 ring-gold-300 -translate-y-1.5 bg-vorhang-600'
          : 'border-vorhang-500/60 bg-buehne-700'
      } ${dimmed ? 'opacity-40' : ''} ${onClick ? 'cursor-pointer hover:-translate-y-1' : ''} ${
        small ? 'w-20 p-1.5' : 'w-28 p-2'
      }`}
    >
      <div className="flex items-center gap-1">
        {def.photo ? (
          <img src={def.photo} alt="" className={`rounded-full object-cover ${small ? 'h-5 w-5' : 'h-7 w-7'}`} />
        ) : (
          <span className={`flex items-center justify-center rounded-full bg-buehne-950/60 ${small ? 'h-5 w-5' : 'h-7 w-7'}`}>
            <Icon size={small ? 11 : 14} className="text-gold-300" />
          </span>
        )}
        <p className={`leading-tight font-semibold text-amber-50 ${small ? 'text-[9px]' : 'text-[11px]'}`}>
          {def.name}
        </p>
      </div>
      {!small && <p className="mt-1 text-[9px] leading-tight text-amber-100/70">{def.description}</p>}
    </button>
  );
}
