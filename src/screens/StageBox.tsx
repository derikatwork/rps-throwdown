// A fighter standing on their home stage, in any box: select and account cards, the
// starter pick, the result screen, the NEW CHALLENGER card. The stage and the sprite are
// drawn at the same whole number of CSS pixels per pixel of art (screens.css, .stage-box;
// review ART-7). `framed` puts the bone frame round the stage itself, so it hugs the
// stage when the stage is a little smaller than its slot. `overlay` goes on top of the
// stage, inside the frame, as the card's banner does.
import type { HTMLAttributes, ReactNode } from 'react';
import type { RosterEntry } from '../fighters/rig';
import { PixelStage } from '../pixel/PixelArt';

type Props = Readonly<{
  entry: RosterEntry;
  children: ReactNode;
  className?: string;
  framed?: boolean;
  overlay?: ReactNode;
  /** A span by default, so it can sit in a button; a div where it holds a heading. */
  as?: 'span' | 'div';
}> &
  Omit<HTMLAttributes<HTMLElement>, 'className' | 'children'>;

export function StageBox({ entry, children, className, framed, overlay, as: Tag = 'span', ...rest }: Props) {
  const classes = ['stage-box', framed ? 'stage-box--framed' : '', className ?? ''].filter(Boolean).join(' ');
  return (
    <Tag className={classes} {...rest}>
      <Tag className="stage-box-window">
        <span className="stage-box-art">
          <PixelStage stageId={entry.fighter.stageId} />
        </span>
        <span className="stage-box-fighter">{children}</span>
        {overlay}
      </Tag>
    </Tag>
  );
}
