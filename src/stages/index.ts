// The stages: one home stage per fighter, in the roster's order.
import type { ComponentType } from 'react';
import { BackwaterTemple } from './BackwaterTemple';
import { BeachAtSundown } from './BeachAtSundown';
import { HallOfTheShrine } from './HallOfTheShrine';
import { HarbourLoft } from './HarbourLoft';
import { NeonDistrict } from './NeonDistrict';
import { RooftopStadium } from './RooftopStadium';
import { TatamiHall } from './TatamiHall';
import { TheDohyo } from './TheDohyo';
import './stages.css';

export type StageEntry = Readonly<{
  id: string;
  name: string;
  /** Whose home stage this is. */
  fighterId: string;
  Art: ComponentType;
}>;

/** Stage space, shared by every stage: a 960×540 canvas, fighters stand on y=460. */
export const STAGE = Object.freeze({ width: 960, height: 540, ground: 460 });

export const STAGES: readonly StageEntry[] = Object.freeze([
  Object.freeze({ id: 'hall-of-the-shrine', name: 'Hall of the Shrine', fighterId: 'rei', Art: HallOfTheShrine }),
  Object.freeze({ id: 'rooftop-stadium', name: 'Rooftop Stadium', fighterId: 'nok', Art: RooftopStadium }),
  Object.freeze({ id: 'neon-district', name: 'Neon District', fighterId: 'jiwoo', Art: NeonDistrict }),
  Object.freeze({ id: 'beach-at-sundown', name: 'Beach at Sundown', fighterId: 'ana', Art: BeachAtSundown }),
  Object.freeze({ id: 'harbour-loft', name: 'Harbour Loft', fighterId: 'meilin', Art: HarbourLoft }),
  Object.freeze({ id: 'tatami-hall', name: 'Tatami Hall', fighterId: 'dmitri', Art: TatamiHall }),
  Object.freeze({ id: 'the-dohyo', name: 'The Dohyo', fighterId: 'tetsuya', Art: TheDohyo }),
  Object.freeze({ id: 'backwater-temple', name: 'Backwater Temple', fighterId: 'ravi', Art: BackwaterTemple }),
]);

/** Look up a stage by an id from outside the code; undefined if unknown. */
export function findStage(id: string): StageEntry | undefined {
  return STAGES.find((s) => s.id === id);
}

/** Look up a stage by an id written in the code. Throws on an unknown id. */
export function stageById(id: string): StageEntry {
  const stage = findStage(id);
  if (!stage) throw new Error(`No stage with id "${id}"`);
  return stage;
}
