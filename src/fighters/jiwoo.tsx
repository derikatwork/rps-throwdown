// Ji-woo Han: Taekwondo. Tall, long legs, blue-trimmed dobok.
// Silhouette notes: the tallest outline (hair swept up into spikes), a long, narrow
// stance up on the balls of both feet, and the rear hand hanging low and back.
import type { Fighter } from '../game/fighter';
import { offHand, type FighterArt } from './rig';

export const jiwoo: Fighter = Object.freeze({
  id: 'jiwoo',
  name: 'Ji-woo Han',
  shortName: 'Ji-woo',
  art: 'Taekwondo',
  stageId: 'neon-district',
  palette: Object.freeze({ primary: '#eef1f7', secondary: '#2456c8', skin: '#e6b993', accent: '#2c2838' }),
  special: Object.freeze({ label: 'Thunder Axe', kind: 'arc', color: '#3d8bff' }),
  finisher: Object.freeze({ label: 'Storm of Nine', durationMs: 4500 }),
  unlock: Object.freeze({ kind: 'starter', winsIfNotChosen: 4 }),
  personality: 'striker',
});

const limb = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export const jiwooArt: FighterArt = Object.freeze({
  body: (t) => (
    <>
      {/* rear leg: long, nearly straight, heel up */}
      <path {...limb} d="M30 199 L42 207" stroke={t.skinShade} strokeWidth={8} />
      <path {...limb} d="M70 121 L54 160 L36 196" stroke={t.primaryShade} strokeWidth={15} />

      {/* front leg: heel up, knee soft */}
      <path {...limb} d="M110 199 L124 207" stroke={t.skin} strokeWidth={8} />
      <path {...limb} d="M85 121 L101 160 L108 195" stroke={t.primary} strokeWidth={15} />
      <path {...limb} d="M93 140 L101 160" stroke={t.primaryShade} strokeWidth={2.5} />

      {/* rear arm: hanging low and back, sleeve to the wrist */}
      <path {...limb} d="M65 86 L53 106 L49 122" stroke={t.primaryShade} strokeWidth={12} />
      {offHand(t, 49, 124, 100)}

      {/* neck */}
      <path {...limb} d="M75 58 L77 70" stroke={t.skinShade} strokeWidth={11} />

      {/* dobok top: a pullover to below the belt, blue V-collar and hem */}
      <path d="M61 90 Q61 74 72 69.5 L85 69.5 Q96 73 95 89 L93 114 L97 130 L59 130 L63 114 Z" fill={t.primary} />
      <path d="M61 90 Q61 75 69 71 L67 114 L59 130 L65 130 L71 116 L73 70 Z" fill={t.primaryShade} />
      <path d="M74 70 L88 70 L82 89 Z" fill={t.skin} />
      <path {...limb} d="M73 70 L82 92 L89 70" stroke={t.secondary} strokeWidth={4} />
      <path {...limb} d="M60.5 128.5 L96 128.5" stroke={t.secondary} strokeWidth={3} />

      {/* belt with its tails */}
      <path d="M63 109 L93 108.5 L94 116 L62 117 Z" fill={t.accent} />
      <path {...limb} d="M90 113 L95 132" stroke={t.accent} strokeWidth={4.5} />
      <path {...limb} d="M88 114 L87 133" stroke={t.accentShade} strokeWidth={4.5} />
      <circle cx={89.5} cy={112.5} r={4.5} fill={t.accentShade} />

      {/* head */}
      <ellipse cx={76} cy={46} rx={13} ry={15} fill={t.skin} />
      <path d="M82 53 Q90.5 52 90 57.5 Q87 62.5 79 61.5 Z" fill={t.skin} />
      <circle cx={67} cy={48} r={3.6} fill={t.skinShade} />
      {/* hair swept up into spikes: the tallest head in the roster */}
      <path
        d="M90.5 40 Q92 31 87 26 L93 17 L82 20 L80 8 L73 18 L65 11 L65 23 Q58 28 61 41 L62 52 Q63 40 70 36 Q80 33 90.5 40 Z"
        fill={t.accent}
      />
      <path {...limb} d="M71 30 L78 22 M79 30 L86 24" stroke={t.accentShade} strokeWidth={2.5} />
      {/* face: brow, eyes, mouth */}
      <path {...limb} d="M77.5 42 L83.5 43.5 M86 43.5 L90.5 42" stroke={t.ink} strokeWidth={2.5} />
      <ellipse cx={81} cy={47.5} rx={1.6} ry={2.4} fill={t.ink} />
      <ellipse cx={87.6} cy={47.5} rx={1.4} ry={2.3} fill={t.ink} />
      <path {...limb} d="M83 56.5 L88 56.5" stroke={t.ink} strokeWidth={2} />
    </>
  ),
  leadArm: (t) => (
    <>
      {/* dobok sleeve to the wrist */}
      <path {...limb} d="M108 82.8 L117 83" stroke={t.skin} strokeWidth={9} />
      <path {...limb} d="M78 82 L109 82.8" stroke={t.primary} strokeWidth={12} />
      <path {...limb} d="M95 78 L100 87" stroke={t.primaryShade} strokeWidth={2.5} />
    </>
  ),
});
