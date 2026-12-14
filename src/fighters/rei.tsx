// Rei Tamura: Shotokan Karate. Lean, white gi, black belt, bare feet, tight stance.
// Silhouette notes: hair tied back in a low bun with a navy tie, the elbow of the
// chambered rear fist (hikite) poking out behind, gi skirt flaring below the belt.
import type { Fighter } from '../game/fighter';
import { offHand, type FighterArt } from './rig';

export const rei: Fighter = Object.freeze({
  id: 'rei',
  name: 'Rei Tamura',
  shortName: 'Rei',
  art: 'Shotokan Karate',
  stageId: 'hall-of-the-shrine',
  palette: Object.freeze({ primary: '#eee8da', secondary: '#2a2733', skin: '#e2b088', accent: '#2f5fbf' }),
  special: Object.freeze({ label: 'Rising Sun', kind: 'shockwave', color: '#ffffff' }),
  finisher: Object.freeze({ label: 'Thousand Fists', durationMs: 4500 }),
  unlock: Object.freeze({ kind: 'starter', winsIfNotChosen: 2 }),
  personality: 'striker',
});

const limb = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export const reiArt: FighterArt = Object.freeze({
  body: (t) => (
    <>
      {/* rear leg: far side, in shade */}
      <path {...limb} d="M44 206 L60 207" stroke={t.skinShade} strokeWidth={8} />
      <path {...limb} d="M71 120 L58 160 L50 196" stroke={t.primaryShade} strokeWidth={17} />

      {/* front leg */}
      <path {...limb} d="M104 205 L121 207" stroke={t.skin} strokeWidth={8} />
      <path {...limb} d="M103 194 L105 204" stroke={t.skin} strokeWidth={8} />
      <path {...limb} d="M84 120 L99 158 L103 193" stroke={t.primary} strokeWidth={17} />
      <path {...limb} d="M91 140 L99 158" stroke={t.primaryShade} strokeWidth={2.5} />

      {/* neck */}
      <path {...limb} d="M75 58 L77 70" stroke={t.skinShade} strokeWidth={12} />

      {/* gi jacket, skirt flaring below the belt */}
      <path
        d="M59 90 Q59 74 71 69 L86 69 Q97 73 96 89 L94 114 L100 134 L56 134 L61 114 Z"
        fill={t.primary}
      />
      <path d="M59 90 Q59 75 68 70.5 L66 114 L56 134 L63 134 L70 116 L72 69.5 Z" fill={t.primaryShade} />
      {/* chest and crossed lapels */}
      <path d="M75 69 L88 69 L83 93 Z" fill={t.skin} />
      <path {...limb} d="M73 69.5 L84 98" stroke={t.primaryShade} strokeWidth={4} />
      <path {...limb} d="M89 70 L84 89" stroke={t.primaryShade} strokeWidth={3} />

      {/* black belt with knot and tails */}
      <path d="M61 111 L94 110 L95 119 L60 120 Z" fill={t.secondary} />
      <path {...limb} d="M92 116 L99 136" stroke={t.secondary} strokeWidth={5} />
      <path {...limb} d="M90 117 L90 138" stroke={t.secondaryShade} strokeWidth={5} />
      <circle cx={91} cy={114.5} r={5} fill={t.secondaryShade} />

      {/* rear arm: hikite, fist chambered at the hip, elbow out behind */}
      <path {...limb} d="M66 86 L50 104 L62 116" stroke={t.primaryShade} strokeWidth={13} />
      {offHand(t, 62, 116, -8)}

      {/* head */}
      <ellipse cx={76} cy={46} rx={13.5} ry={15.5} fill={t.skin} />
      <path d="M82 53 Q91 52 90 57.5 Q87 63 79 62 Z" fill={t.skin} />
      <circle cx={66.5} cy={48} r={3.8} fill={t.skinShade} />
      {/* hair swept back into a low bun, tied in navy (no headband: a white gi with a
          red headband reads as someone else's character) */}
      <circle cx={56} cy={34} r={6.5} fill={t.secondary} />
      <path d="M91 39 Q90 27 77 25.5 Q64 25.5 60 36 L60 53 Q62 40 72 35.5 Q83 33 91 39 Z" fill={t.ink} />
      <path {...limb} d="M61 30 L58 38" stroke={t.accent} strokeWidth={3.5} />
      {/* face: brow, eyes, mouth */}
      <path {...limb} d="M77.5 41.5 L83.5 43.5 M86 43.5 L90.5 41.5" stroke={t.ink} strokeWidth={2.5} />
      <ellipse cx={81} cy={47.5} rx={1.7} ry={2.5} fill={t.ink} />
      <ellipse cx={88} cy={47.5} rx={1.5} ry={2.4} fill={t.ink} />
      <path {...limb} d="M83 56.5 L88.5 56" stroke={t.ink} strokeWidth={2} />
    </>
  ),
  leadArm: (t) => (
    <>
      {/* gi sleeve to mid-forearm, then bare forearm */}
      <path {...limb} d="M102 82.6 L117 83" stroke={t.skin} strokeWidth={9} />
      <path {...limb} d="M78 82 L102 82.6" stroke={t.primary} strokeWidth={13} />
      <path {...limb} d="M103 76.6 L103 88.6" stroke={t.primaryShade} strokeWidth={2.5} />
    </>
  ),
});
