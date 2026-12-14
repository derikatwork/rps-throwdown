// Ravi Menon: Kalaripayattu. Sinewy, oiled skin, red waistcloth, coiled stance.
// Silhouette notes: the lowest, longest stance (the rear leg stretched far back, the
// front knee driven past the toes), the rear fist raised high behind like a tail, and
// long hair tied in a knot at the front of the crown.
import type { Fighter } from '../game/fighter';
import { offHand, type FighterArt } from './rig';

export const ravi: Fighter = Object.freeze({
  id: 'ravi',
  name: 'Ravi Menon',
  shortName: 'Ravi',
  art: 'Kalaripayattu',
  stageId: 'backwater-temple',
  palette: Object.freeze({ primary: '#bf2f24', secondary: '#e8b84a', skin: '#8a5434', accent: '#f08a24' }),
  special: Object.freeze({ label: 'Serpent Strike', kind: 'lunge', color: '#ff8a1f' }),
  finisher: Object.freeze({ label: 'Coil of the Serpent', durationMs: 4500 }),
  unlock: Object.freeze({ kind: 'beatAll' }),
  personality: 'grappler',
});

const limb = { fill: 'none', strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
const band = { fill: 'none', strokeLinecap: 'butt' } as const;

export const raviArt: FighterArt = Object.freeze({
  body: (t) => (
    <>
      {/* rear arm: raised high behind, coiled to strike */}
      <path {...limb} d="M66 86 L46 78 L36 58" stroke={t.skinShade} strokeWidth={9} />
      <path {...band} d="M55.5 81.8 L51 80" stroke={t.accent} strokeWidth={10.5} />
      {offHand(t, 35, 56, -105)}

      {/* rear leg: stretched far back and low */}
      <path {...limb} d="M4 205 L20 207" stroke={t.skinShade} strokeWidth={8} />
      <path {...limb} d="M70 124 L40 164 L14 199" stroke={t.skinShade} strokeWidth={11} />

      {/* front leg: the knee driven forward past the toes */}
      <path {...limb} d="M110 205 L128 207" stroke={t.skin} strokeWidth={8} />
      <path {...limb} d="M86 124 L121 152 L112 199" stroke={t.skin} strokeWidth={12} />
      <path {...limb} d="M100 134 L108 140" stroke={t.white} strokeWidth={2} />

      {/* neck */}
      <path {...limb} d="M76 58 L78 70" stroke={t.skinShade} strokeWidth={10} />

      {/* bare, sinewy torso with a sheen of oil */}
      <path d="M62 88 Q63 74 74 69.5 L86 69.5 Q96 73 95 88 L91 114 L68 114 Z" fill={t.skin} />
      <path d="M62 88 Q63 75 70 71 L69 114 L68 114 Z" fill={t.skinShade} />
      <path {...limb} d="M77 89 Q84 94 91 89" stroke={t.skinShade} strokeWidth={2.5} />
      <path {...limb} d="M80 98 L88 98 M80 106 L88 106 M84 95 L84 110" stroke={t.skinShade} strokeWidth={2} />
      <path {...limb} d="M74 76 L80 74" stroke={t.white} strokeWidth={2} />

      {/* the red waistcloth, gold border, its tail hanging in front */}
      <path d="M66 112 L94 112 L97 132 L62 132 Z" fill={t.primary} />
      <path d="M66 112 L72 112 L70 132 L62 132 Z" fill={t.primaryShade} />
      <path {...band} d="M64.5 129.5 L96 129.5" stroke={t.secondary} strokeWidth={3} />
      <path d="M90 130 L98 130 L103 160 L93 158 Z" fill={t.primary} />
      <path {...band} d="M93.6 156 L102.4 158" stroke={t.secondary} strokeWidth={3} />

      {/* head: long hair tied in a knot at the front of the crown, a moustache */}
      <ellipse cx={78} cy={46} rx={13} ry={15} fill={t.skin} />
      <path d="M84 53 Q92 52 91.5 57.5 Q89 62.5 81 61.5 Z" fill={t.skin} />
      <circle cx={68} cy={48} r={3.6} fill={t.skinShade} />
      <path d="M92 40 Q90 28 78 27.5 Q65 28 63 42 L64 54 Q66 40 73 36 Q83 33 92 40 Z" fill={t.ink} />
      <circle cx={88} cy={26} r={6.5} fill={t.ink} />
      <path {...limb} d="M83 31 L91 31" stroke={t.accent} strokeWidth={2.5} />
      {/* face: brow, eyes, moustache */}
      <path {...limb} d="M79 42 L85 43.5 M87.5 43.5 L92 42" stroke={t.ink} strokeWidth={2.5} />
      <ellipse cx={82.5} cy={47.5} rx={1.5} ry={2.3} fill={t.ink} />
      <ellipse cx={89} cy={47.5} rx={1.3} ry={2.2} fill={t.ink} />
      <path {...limb} d="M83 54.5 Q88 52.5 92.5 55" stroke={t.ink} strokeWidth={3} />
    </>
  ),
  leadArm: (t) => (
    <>
      {/* bare, sinewy arm with an orange thread at the bicep */}
      <path {...limb} d="M78 82 L118 83" stroke={t.skin} strokeWidth={9} />
      <path {...band} d="M89 82.3 L92 82.4" stroke={t.accent} strokeWidth={10.5} />
      <path {...limb} d="M98 78.5 L106 78.8" stroke={t.white} strokeWidth={2} />
    </>
  ),
});
