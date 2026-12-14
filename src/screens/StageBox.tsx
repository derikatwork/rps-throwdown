// A fighter standing on their home stage, in any box: select cards, the result screen.
import type { ReactNode } from 'react';
import type { RosterEntry } from '../fighters/rig';
import { PixelStage } from '../pixel/PixelArt';

export function StageBox({ entry, children, className }: { entry: RosterEntry; children: ReactNode; className?: string }) {
  return (
    <span className={`stage-box${className ? ` ${className}` : ''}`}>
      <span className="stage-box-art">
        <PixelStage stageId={entry.fighter.stageId} />
      </span>
      <span className="stage-box-fighter">{children}</span>
    </span>
  );
}
