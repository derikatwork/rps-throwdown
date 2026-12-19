// The unlock moment (SPEC.md, "The unlock moment"). When a match unlocks a fighter, the
// result screen holds and plays this card first: the stage slides in, the fighter steps
// on and strikes a pose, their name and art print, and NEW CHALLENGER stamps across.
// Any key or tap during the sequence shows the finished card; Continue (or Escape)
// dismisses it. With reduced motion the card opens finished.
//
// One press does one thing (review DEV-2, UX-18). Pressed while the card plays, Continue
// shows the finished card, like any other key or tap. And for a moment after a card opens,
// and again after it finishes, nothing dismisses it, so a double click or a key mashed
// through the finisher can't skip a card the player never saw, or land on the result screen.
import { useEffect, useRef, useState, type CSSProperties, type KeyboardEvent } from 'react';
import type { RosterEntry } from '../fighters/rig';
import { isSkipKey } from '../fx/skip';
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

/** How long a card can't be dismissed after it opens and after it finishes. */
export const CHALLENGER_GUARD_MS = 400;

const reached = (phase: ChallengerPhase, beat: ChallengerPhase) => CHALLENGER_PHASES.indexOf(phase) >= CHALLENGER_PHASES.indexOf(beat);

type Props = Readonly<{
  entry: RosterEntry;
  /** "2 of 3" when one match unlocked several fighters. */
  count?: Readonly<{ at: number; of: number }>;
  onContinue: () => void;
  /** Open finished, for the reduced-motion preference and for tests. */
  still?: boolean;
}>;

/**
 * Text printed a letter at a time: each letter its own box with its place (--i), so the
 * print shows whole letters only (review ART-3). The text reads the same to the
 * accessibility tree as one run.
 */
function Letters({ text }: { text: string }) {
  return [...text].map((c, i) => (
    <span key={i} style={{ '--i': i } as CSSProperties}>
      {c}
    </span>
  ));
}

export function NewChallenger({ entry, count, onContinue, still: startStill }: Props) {
  const timeline = challengerTimeline(entry);
  const [still, setStill] = useState(() => startStill ?? prefersReducedMotion());
  const [phase, setPhase] = useState<ChallengerPhase>(still ? 'done' : 'stage');
  const dialog = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  // When the card opened or finished: it can't be dismissed that soon after.
  const settledAt = useRef(performance.now());
  const settling = () => performance.now() - settledAt.current < CHALLENGER_GUARD_MS;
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
  const done = phase === 'done';
  useEffect(() => {
    if (done) {
      // Finishing on its own counts as settling too, except when it opened finished.
      if (!startStill && !prefersReducedMotion()) settledAt.current = performance.now();
      button.current?.focus({ preventScroll: true });
    } else dialog.current?.focus({ preventScroll: true });
  }, [done]);

  /** Show the finished card. */
  const finish = () => {
    if (!done) setStill(true);
  };
  const dismiss = () => {
    if (!settling()) onContinue();
  };
  /** Continue: finish a card still playing, dismiss a finished one. */
  const activate = () => (done ? dismiss() : finish());
  const onKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'Tab') {
      e.preventDefault(); // one control, and focus stays in the card
      if (!done) setStill(true);
      button.current?.focus();
      return;
    }
    // A key held down from the screen before, a modifier, a shortcut or a browser key:
    // never acts on the card, and is left to the browser.
    if (e.repeat) {
      e.preventDefault();
      return;
    }
    if (!isSkipKey(e)) return;
    e.preventDefault();
    if (e.key === 'Escape') dismiss();
    else if (e.key === 'Enter' || e.key === ' ') {
      if (e.target === button.current) activate();
      else finish();
    } else finish();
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
        if (e.target === button.current) activate();
        else finish();
      }}
    >
      <div className="challenger-card px-frame">
        {count && count.of > 1 ? (
          <p className="eyebrow challenger-count">
            Unlocked {count.at} of {count.of}
          </p>
        ) : null}
        <StageBox
          as="div"
          entry={entry}
          className="challenger-stage"
          framed
          {...on('stage')}
          overlay={
            <h2 id="challenger-title" className="challenger-banner" {...on('banner')}>
              <span>New challenger</span>
            </h2>
          }
        >
          <span className="challenger-fighter" {...on('enter')}>
            <PixelFighter entry={entry} state={reached(phase, 'pose') ? 'win' : 'rest'} />
          </span>
        </StageBox>
        <p id="challenger-who" className="challenger-who">
          <b className="challenger-name" {...on('name')}>
            <Letters text={f.name} />
          </b>
          <span className="challenger-art" {...on('art')}>
            <Letters text={f.art} />
          </span>
          <span className="challenger-note" {...on('done')}>
            Now in fighter select.
          </span>
        </p>
        <button type="button" ref={button} className="btn challenger-continue">
          Continue
        </button>
      </div>
    </div>
  );
}
