// The unlock moment (SPEC.md, "The unlock moment"). When a match unlocks a fighter, the
// result screen holds and plays this card first: the stage slides in, the fighter steps
// on and strikes a pose, their name and art print, and NEW CHALLENGER stamps across.
// Any key or tap during the sequence shows the finished card; Continue (or Escape)
// dismisses it. With reduced motion the card opens finished.
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import type { RosterEntry } from '../fighters/rig';
import { prefersReducedMotion } from '../fx/reel';
import { PixelFighter } from '../pixel/PixelArt';
import { StageBox } from './StageBox';

/** The beats of the card, in order. Each element shows from its beat on. */
export const CHALLENGER_PHASES = ['stage', 'enter', 'pose', 'name', 'art', 'banner', 'done'] as const;
export type ChallengerPhase = (typeof CHALLENGER_PHASES)[number];

/** How long each letter of the name and the art takes to print. */
export const PRINT_MS = { name: 70, art: 35 } as const;

/**
 * When each beat starts, in ms from the card opening, for this fighter: the name and art
 * print a letter at a time, so a longer name holds the banner back a little.
 */
export function challengerTimeline(entry: RosterEntry): ReadonlyArray<Readonly<{ phase: ChallengerPhase; at: number }>> {
  const name = entry.fighter.name.length * PRINT_MS.name;
  const art = entry.fighter.art.length * PRINT_MS.art;
  const beats: Array<[ChallengerPhase, number]> = [
    ['stage', 0],
    ['enter', 520], // the stage has slid in
    ['pose', 1180], // the fighter has walked on
    ['name', 1500],
    ['art', 1500 + name + 120],
    ['banner', 1500 + name + 120 + art + 160],
  ];
  const banner = beats[beats.length - 1]![1];
  beats.push(['done', banner + 420]);
  return beats.map(([phase, at]) => Object.freeze({ phase, at }));
}

const reached = (phase: ChallengerPhase, beat: ChallengerPhase) => CHALLENGER_PHASES.indexOf(phase) >= CHALLENGER_PHASES.indexOf(beat);

type Props = Readonly<{
  entry: RosterEntry;
  /** "2 of 3" when one match unlocked several fighters. */
  count?: Readonly<{ at: number; of: number }>;
  onContinue: () => void;
  /** Open finished, for the reduced-motion preference and for tests. */
  still?: boolean;
}>;

export function NewChallenger({ entry, count, onContinue, still: startStill }: Props) {
  const timeline = challengerTimeline(entry);
  const [still, setStill] = useState(() => startStill ?? prefersReducedMotion());
  const [phase, setPhase] = useState<ChallengerPhase>(still ? 'done' : 'stage');
  const dialog = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const f = entry.fighter;

  // Run the beats. Skipping clears what's left and shows the finished card.
  useEffect(() => {
    if (still) {
      setPhase('done');
      return;
    }
    // The timeline is the same for the same fighter, and the card remounts for the next.
    const timers = timeline.slice(1).map(({ phase: p, at }) => window.setTimeout(() => setPhase(p), at));
    return () => timers.forEach((id) => window.clearTimeout(id));
  }, [still]);

  // The card is modal. Focus starts on the card itself, so a key pressed to skip the
  // finisher doesn't also dismiss it, and moves to Continue once the card is complete.
  useEffect(() => {
    if (phase === 'done') button.current?.focus({ preventScroll: true });
    else dialog.current?.focus({ preventScroll: true });
  }, [phase === 'done']);

  const finish = () => {
    if (phase !== 'done') setStill(true);
  };
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    // A key held down from the screen before repeats: it never acts on the card.
    if (e.repeat) {
      e.preventDefault();
      return;
    }
    if (e.key === 'Escape') {
      e.preventDefault();
      onContinue();
    } else if (e.key === 'Tab') {
      e.preventDefault(); // one control, and focus stays in the card
      if (phase === 'done') button.current?.focus();
    } else if (phase !== 'done') {
      e.preventDefault();
      finish();
    }
  };

  const on = (beat: ChallengerPhase) => (reached(phase, beat) ? { 'data-on': '' } : {});
  return (
    <div
      ref={dialog}
      className="challenger"
      tabIndex={-1}
      role="dialog"
      aria-modal="true"
      aria-labelledby="challenger-title"
      aria-describedby="challenger-who"
      data-phase={phase}
      data-fighter={f.id}
      {...(still ? { 'data-still': '' } : {})}
      onKeyDownCapture={onKeyDown}
      onClick={(e) => {
        if (e.target !== button.current) finish();
      }}
    >
      <div className="challenger-card px-frame">
        {count && count.of > 1 ? (
          <p className="eyebrow challenger-count">
            Unlocked {count.at} of {count.of}
          </p>
        ) : null}
        <div className="challenger-stage" {...on('stage')}>
          <StageBox entry={entry} className="challenger-stage-box">
            <span className="challenger-fighter" {...on('enter')}>
              <PixelFighter entry={entry} state={reached(phase, 'pose') ? 'win' : 'rest'} />
            </span>
          </StageBox>
          <h2 id="challenger-title" className="challenger-banner" {...on('banner')}>
            <span>New challenger</span>
          </h2>
        </div>
        <p id="challenger-who" className="challenger-who">
          <b className="challenger-name" style={{ '--chars': f.name.length } as CSSProperties} {...on('name')}>
            {f.name}
          </b>
          <span className="challenger-art" style={{ '--chars': f.art.length } as CSSProperties} {...on('art')}>
            {f.art}
          </span>
          <span className="challenger-note" {...on('done')}>
            Now in fighter select.
          </span>
        </p>
        <button type="button" ref={button} className="btn challenger-continue" onClick={onContinue}>
          Continue
        </button>
      </div>
    </div>
  );
}
