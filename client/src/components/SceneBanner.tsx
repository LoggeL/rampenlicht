import { Drama, Heart, Star, Zap } from 'lucide-react';
import type { SceneCard } from '../../../shared/engine/cards';
import { STAT_NAMES, TWIST_INFO } from '../../../shared/engine/cards';

export function SceneBanner({ scene, sceneIndex }: { scene: SceneCard; sceneIndex: number }) {
  const akt = Math.floor(sceneIndex / 3) + 1;
  const szene = (sceneIndex % 3) + 1;
  const twist = TWIST_INFO[scene.twist];

  const statLabel =
    scene.stat === 'all' ? (
      <span className="flex items-center gap-1 font-bold text-gold-300">
        <Star size={13} /> <Zap size={13} /> <Heart size={13} /> Gesamtwertung!
      </span>
    ) : (
      <span className="flex items-center gap-1 font-bold text-gold-300">
        {scene.stat === 'bp' && <Star size={13} />}
        {scene.stat === 'im' && <Zap size={13} />}
        {scene.stat === 'ch' && <Heart size={13} />}
        {STAT_NAMES[scene.stat]}
      </span>
    );

  return (
    <div
      className={`rounded-xl border px-3 py-2 text-center ${
        scene.finale
          ? 'border-gold-400 bg-gradient-to-b from-vorhang-600 to-buehne-800 animate-spotlight'
          : 'border-vorhang-500/50 bg-buehne-800/90'
      }`}
    >
      <p className="text-[10px] tracking-widest text-amber-100/60 uppercase">
        {scene.finale ? 'Finale' : `Akt ${akt} · Szene ${szene}`} — {scene.play} ({scene.year})
      </p>
      <p className="font-display flex items-center justify-center gap-2 text-lg font-bold text-amber-50">
        <Drama size={18} className="text-gold-400" />
        {scene.title}
      </p>
      <div className="mt-0.5 flex items-center justify-center gap-3 text-xs">
        {statLabel}
        {twist.name && (
          <span className="rounded bg-buehne-950/70 px-1.5 py-0.5 text-amber-200/90" title={twist.description}>
            ⚡ {twist.name}: {twist.description}
          </span>
        )}
      </div>
    </div>
  );
}
