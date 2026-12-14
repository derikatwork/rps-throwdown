// Dmitri Volkov: Judo. Heavy, thick blue judogi, braced posture.
// Silhouette notes: the broadest shoulders in the roster, a square flat-top and full
// beard, the heavy jacket skirt, a wide braced stance, and the rear hand out for a grip.
import type { Fighter } from '../game/fighter';
import { offHand, type FighterArt } from './rig';

export const dmitri: Fighter = Object.freeze({
  id: 'dmitri',
  name: 'Dmitri Volkov',
  shortName: 'Dmitri',
  art: 'Judo',
  stageId: 'tatami-hall',
  palette: Object.freeze({ primary: '#3a6fd4', secondary: '#27232f', skin: '#efc6a4', accent: '#9a5530' }),
  special: Object.freeze({ label: 'Tenchi Throw', kind: 'slam', color: '#e0c9a0' }),
  finisher: Object.freeze({ label: 'Mountain Falls', durationMs: 4500 }),
  unlock: Object.freeze({ kind: 'winStreak', n: 3 }),
  personality: 'grappler',
});

const limb = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;

export const dmitriArt: FighterArt = Object.freeze({
  body: (t) => (
    <>
      {/* rear leg: wide, braced, foot flat */}
      <path {...limb} d="M24 205 L42 206.5" stroke={t.skinShade} strokeWidth={9} />
      <path {...limb} d="M68 124 L46 160 L36 196" stroke={t.primaryShade} strokeWidth={20} />

      {/* front leg */}
      <path {...limb} d="M114 205 L132 206.5" stroke={t.skin} strokeWidth={9} />
      <path {...limb} d="M90 124 L113 160 L118 196" stroke={t.primary} strokeWidth={20} />
      <path {...limb} d="M104 147 L113 160" stroke={t.primaryShade} strokeWidth={2.5} />

      {/* thick neck */}
      <path {...limb} d="M76 58 L78 68" stroke={t.skinShade} strokeWidth={17} />

      {/* rear arm: heavy sleeve, reaching forward for a grip */}
      <path {...limb} d="M60 88 L62 112 L90 104" stroke={t.primaryShade} strokeWidth={16} />
      <path {...limb} d="M82 106.5 L94 103" stroke={t.skinShade} strokeWidth={10} />
      {offHand(t, 95, 102, -15)}

      {/* heavy judogi jacket, skirt flaring below the belt */}
      <path d="M50 92 Q50 72 66 67 L90 67 Q106 71 105 90 L103 118 L109 142 L47 142 L53 118 Z" fill={t.primary} />
      <path d="M50 92 Q51 74 61 69 L60 118 L47 142 L55 142 L66 120 L68 68 Z" fill={t.primaryShade} />
      {/* thick lapels over the chest */}
      <path d="M76 68 L90 68 L84 90 Z" fill={t.skin} />
      <path {...limb} d="M71 68 L86 104" stroke={t.primaryShade} strokeWidth={8} />
      <path {...limb} d="M91 69 L85 92" stroke={t.primaryShade} strokeWidth={5} />

      {/* belt, knot and tails */}
      <path d="M53 112 L103 111 L104 121 L52 122 Z" fill={t.secondary} />
      <path {...limb} d="M99 118 L105 140" stroke={t.secondary} strokeWidth={5} />
      <path {...limb} d="M97 119 L97 141" stroke={t.secondaryShade} strokeWidth={5} />
      <circle cx={98} cy={116.5} r={5.5} fill={t.secondaryShade} />

      {/* head: square flat-top, full beard */}
      <ellipse cx={77} cy={47} rx={14} ry={15} fill={t.skin} />
      <path d="M83 54 Q92 53 91.5 58.5 Q88.5 63.5 80 62.5 Z" fill={t.skin} />
      <circle cx={67} cy={48} r={3.8} fill={t.skinShade} />
      <path d="M63 46 L63 30 L91 30 L91 39 Q85 36 77 36 Q69 36 66 48 Z" fill={t.accent} />
      <path {...limb} d="M65 33 L89 33" stroke={t.accentShade} strokeWidth={2} />
      <path d="M68 50 Q68 66 80 68 Q92 68 93 56 L92 52 Q87 58 81 57 Q74 56 71 50 Z" fill={t.accent} />
      {/* face: heavy brow, eyes, mouth through the beard */}
      <path {...limb} d="M77 42 L84 43.5 M86 43.5 L91 42.5" stroke={t.accentShade} strokeWidth={3} />
      <ellipse cx={81} cy={47.5} rx={1.5} ry={2.2} fill={t.ink} />
      <ellipse cx={87.5} cy={47.5} rx={1.3} ry={2.1} fill={t.ink} />
      <path {...limb} d="M83 58.5 L89 58" stroke={t.ink} strokeWidth={2} />
    </>
  ),
  leadArm: (t) => (
    <>
      {/* heavy sleeve to the forearm */}
      <path {...limb} d="M100 82.5 L117 83" stroke={t.skin} strokeWidth={10.5} />
      <path {...limb} d="M78 82 L101 82.5" stroke={t.primary} strokeWidth={16} />
      <path {...limb} d="M101 75 L101 90" stroke={t.primaryShade} strokeWidth={2.5} />
    </>
  ),
});
