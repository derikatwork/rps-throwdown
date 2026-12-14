// Nok Chaiyo: Muay Thai. Wiry, red trunks, rope hand wraps, prajioud armbands.
// Silhouette notes: upright and narrow, cropped head with the stiff mongkol tail
// sticking up behind, rear fist high at the chin, flared trunks, lead heel raised.
import type { Fighter } from '../game/fighter';
import { offHand, type FighterArt } from './rig';

export const nok: Fighter = Object.freeze({
  id: 'nok',
  name: 'Nok Chaiyo',
  shortName: 'Nok',
  art: 'Muay Thai',
  stageId: 'rooftop-stadium',
  palette: Object.freeze({ primary: '#d1232f', secondary: '#f3cf5f', skin: '#a8734a', accent: '#2f6fe0' }),
  special: Object.freeze({ label: 'Eight Limbs', kind: 'burst', color: '#ff2d3c' }),
  finisher: Object.freeze({ label: 'Ruin of the Ram', durationMs: 4500 }),
  unlock: Object.freeze({ kind: 'starter', winsIfNotChosen: 3 }),
  personality: 'striker',
});

const limb = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
/** Bands (armbands, wraps) sit across a limb, so they get square ends. */
const band = { fill: 'none', strokeLinecap: 'butt' } as const;

export const nokArt: FighterArt = Object.freeze({
  body: (t) => (
    <>
      {/* mongkol tail: stiff, sticking up and back */}
      <path {...limb} d="M64 39 Q54 34 50 22" stroke={t.white} strokeWidth={4.5} />

      {/* rear leg: far side, flat foot, weight on it */}
      <path {...limb} d="M52 206 L68 207" stroke={t.skinShade} strokeWidth={8} />
      <path {...limb} d="M72 126 L64 164 L58 200" stroke={t.skinShade} strokeWidth={11} />

      {/* front leg: light, heel raised */}
      <path {...limb} d="M107 199 L119 207" stroke={t.skin} strokeWidth={7.5} />
      <path {...limb} d="M84 126 L100 162 L106 198" stroke={t.skin} strokeWidth={11} />
      <path {...band} d="M104.5 185 L105.8 196" stroke={t.secondary} strokeWidth={12.5} />

      {/* neck */}
      <path {...limb} d="M75 58 L77 70" stroke={t.skinShade} strokeWidth={11} />

      {/* bare, wiry torso */}
      <path d="M62 88 Q62 74 72 69.5 L85 69.5 Q95 73 94 88 L89 110 L67 110 Z" fill={t.skin} />
      <path d="M62 88 Q62 75 69 71 L68 110 L67 110 Z" fill={t.skinShade} />
      <path {...limb} d="M77 90 Q83 95 90 90" stroke={t.skinShade} strokeWidth={2.5} />
      <path {...limb} d="M84 97 L84 106" stroke={t.skinShade} strokeWidth={2} />

      {/* flared trunks with a wide waistband */}
      <path d="M65 112 L91 112 L96 126 L107 146 L85 150 L79 136 L73 150 L52 146 L62 126 Z" fill={t.primary} />
      <path d="M65 112 L72 112 L70 128 L73 150 L52 146 L62 126 Z" fill={t.primaryShade} />
      <path d="M65 104 L91 104 L92 116 L64 116 Z" fill={t.secondary} />
      <path {...limb} d="M70 110 L86 110" stroke={t.secondaryShade} strokeWidth={2.5} />

      {/* rear arm: high guard, fist at the chin, rope wraps and prajioud */}
      <path {...limb} d="M68 86 L80 106 L93 79" stroke={t.skinShade} strokeWidth={9} />
      <path {...band} d="M71 91 L74.2 96.4" stroke={t.accentShade} strokeWidth={12} />
      <path {...band} d="M87.6 90.2 L91.6 81.6" stroke={t.secondary} strokeWidth={11.5} />
      {offHand(t, 93, 78, -72)}

      {/* head: cropped hair, mongkol ring */}
      <ellipse cx={76} cy={46.5} rx={13} ry={15} fill={t.skin} />
      <path d="M81.5 53 Q90 52 89.5 57.5 Q87 62.5 79 61.5 Z" fill={t.skin} />
      <circle cx={67} cy={48.5} r={3.6} fill={t.skinShade} />
      <path d="M89 38 Q85 29.5 75.5 30.5 Q63 31.5 62.5 44 L64.5 49 Q65.5 39 73 36.5 Q83 34 89 38 Z" fill={t.ink} />
      <path {...limb} d="M62.5 41 Q76 33.5 90 37.5" stroke={t.white} strokeWidth={5.5} />
      <path {...band} d="M70 36.8 L70.4 41.6 M78 35 L78.2 39.8" stroke={t.accent} strokeWidth={2.5} />
      {/* face: brow, eyes, mouth */}
      <path {...limb} d="M77.5 43 L83 44.5 M85.5 44.5 L89.5 43.5" stroke={t.ink} strokeWidth={2.5} />
      <ellipse cx={80.5} cy={48} rx={1.5} ry={2.2} fill={t.ink} />
      <ellipse cx={87} cy={48} rx={1.4} ry={2.1} fill={t.ink} />
      <path {...limb} d="M82.5 56 L87.5 56" stroke={t.ink} strokeWidth={2} />
    </>
  ),
  leadArm: (t) => (
    <>
      {/* bare arm, prajioud on the upper arm, rope wraps to the wrist */}
      <path {...limb} d="M78 82 L118 83" stroke={t.skin} strokeWidth={9.5} />
      <path {...band} d="M86 82.2 L92 82.3" stroke={t.accent} strokeWidth={13.5} />
      <path {...limb} d="M89.5 88.5 L88.5 93.5" stroke={t.accent} strokeWidth={3} />
      <path {...band} d="M105 82.7 L119 83" stroke={t.secondary} strokeWidth={11.5} />
      <path {...limb} d="M108.5 78.5 L110.5 87.5 M113 78.5 L115 87.5" stroke={t.secondaryShade} strokeWidth={2} />
    </>
  ),
});
