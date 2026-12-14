// A fighter standing on their home stage, in any box: select cards, the result screen.
import type { ReactNode } from 'react';
import { stageById } from '../stages';
import type { RosterEntry } from '../fighters/rig';

export function StageBox({ entry, children, className }: { entry: RosterEntry; children: ReactNode; className?: string }) {
  const stage = stageById(entry.fighter.stageId);
  return (
    <span className={`stage-box${className ? ` ${className}` : ''}`}>
      <span className="stage-box-art">
        <stage.Art />
      </span>
      <span className="stage-box-fighter">{children}</span>
    </span>
  );
}
