// The stages. Milestone 4 adds the remaining six here.
import type { ComponentType } from 'react';
import { HallOfTheShrine } from './HallOfTheShrine';
import { RooftopStadium } from './RooftopStadium';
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
