// Ana Beatriz Vilar: Capoeira. Athletic, loose white trousers, yellow cord, bare torso wrap.
// Silhouette notes: a big crown of curls, the widest, lowest stance in the roster (the
// ginga), wide trouser legs flaring at the ankle, and the rear forearm up before the face.
import type { Fighter } from '../game/fighter';
import { offHand, type FighterArt } from './rig';

export const ana: Fighter = Object.freeze({
  id: 'ana',
  name: 'Ana Beatriz Vilar',
  shortName: 'Ana',
  art: 'Capoeira',
  stageId: 'beach-at-sundown',
  palette: Object.freeze({ primary: '#f3eee4', secondary: '#f2c230', skin: '#8f5c3c', accent: '#1d9a77' }),
  special: Object.freeze({ label: 'Ginga Reversal', kind: 'arc', color: '#ffc93c' }),
  finisher: Object.freeze({ label: 'Wheel of the Moon', durationMs: 4500 }),
  unlock: Object.freeze({ kind: 'totalWins', n: 5 }),
  personality: 'evasive',
});

const limb = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const band = { fill: 'none', strokeLinecap: 'butt' } as const;

export const anaArt: FighterArt = Object.freeze({
  body: (t) => (
    <>
      {/* curls behind the head */}
      <g fill={t.ink}>
        <circle cx={63} cy={30} r={13} />
        <circle cx={76} cy={23} r={11} />
        <circle cx={55} cy={43} r={11} />
        <circle cx={88} cy={28} r={9} />
        <circle cx={58} cy={57} r={8} />
      </g>

      {/* rear leg: stepped far back, knee bent, bare foot */}
      <path {...limb} d="M12 206 L28 207" stroke={t.skinShade} strokeWidth={8} />
      <path {...limb} d="M71 118 L44 156 L26 192" stroke={t.primaryShade} strokeWidth={21} />
      <path d="M14 182 L38 190 L34 204 L10 200 Z" fill={t.primaryShade} />

      {/* front leg: deep bend over the front foot */}
      <path {...limb} d="M112 206 L128 207" stroke={t.skin} strokeWidth={8} />
      <path {...limb} d="M86 118 L111 152 L114 188" stroke={t.primary} strokeWidth={21} />
      <path d="M102 186 L126 186 L128 202 L100 202 Z" fill={t.primary} />
      <path {...limb} d="M100 141 L111 152" stroke={t.primaryShade} strokeWidth={2.5} />

      {/* neck */}
      <path {...limb} d="M77 58 L78 70" stroke={t.skinShade} strokeWidth={10} />

      {/* bare midriff, chest wrap, leaning into the ginga */}
      <path d="M63 88 Q64 74 75 70 L87 70 Q97 74 95 88 L91 112 L68 112 Z" fill={t.skin} />
      <path d="M63 88 Q64 75 71 71.5 L70 112 L68 112 Z" fill={t.skinShade} />
      <path d="M63 77 Q72 70 92 72 L96 90 L64 92 Z" fill={t.accent} />
      <path d="M63 77 Q66 73 71 72 L70 92 L64 92 Z" fill={t.accentShade} />
      <path {...limb} d="M80 99 L80 107" stroke={t.skinShade} strokeWidth={2} />

      {/* loose white trousers to the waist, the yellow cord knotted at the hip */}
      <path d="M66 110 L92 110 L96 126 L62 126 Z" fill={t.primary} />
      <path d="M66 110 L72 110 L70 126 L62 126 Z" fill={t.primaryShade} />
      <path {...band} d="M65 113 L93 113" stroke={t.secondary} strokeWidth={4} />
      <path {...limb} d="M90 114 L96 134 M88 115 L88 136" stroke={t.secondary} strokeWidth={3} />
      <circle cx={89} cy={114} r={3.5} fill={t.secondaryShade} />

      {/* rear arm: up before the face, guarding */}
      <path {...limb} d="M68 84 L90 76 L98 56" stroke={t.skinShade} strokeWidth={9} />
      {offHand(t, 98, 54, -78)}

      {/* head, curls framing the face */}
      <ellipse cx={77} cy={46} rx={13} ry={15} fill={t.skin} />
      <path d="M83 53 Q91.5 52 91 57.5 Q88 63 80 62 Z" fill={t.skin} />
      <circle cx={68} cy={48} r={3.6} fill={t.skinShade} />
      <path d="M91 39 Q90 28 78 26.5 Q64 27 62 42 L62 52 Q64 40 72 35.5 Q83 33 91 39 Z" fill={t.ink} />
      <circle cx={63} cy={46} r={5} fill={t.ink} />
      {/* face: brow, eyes, mouth */}
      <path {...limb} d="M78.5 42 L84 43.5 M86.5 43.5 L91 42" stroke={t.ink} strokeWidth={2.5} />
      <ellipse cx={81.6} cy={47.5} rx={1.6} ry={2.4} fill={t.ink} />
      <ellipse cx={88} cy={47.5} rx={1.4} ry={2.3} fill={t.ink} />
      <path {...limb} d="M83.5 56 Q86 57.5 88.5 56" stroke={t.ink} strokeWidth={2} />
    </>
  ),
  leadArm: (t) => (
    <>
      {/* bare arm, a cord bracelet at the wrist */}
      <path {...limb} d="M78 82 L118 83" stroke={t.skin} strokeWidth={9.5} />
      <path {...band} d="M109 82.8 L113 82.9" stroke={t.secondary} strokeWidth={11} />
      <path {...limb} d="M88 86 L100 86.5" stroke={t.skinShade} strokeWidth={2} />
    </>
  ),
});
