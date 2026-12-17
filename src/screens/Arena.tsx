// The arena: two home stages split on a diagonal, the HUD, and the round loop.
// The pure state machine in game/round.ts decides what may happen; this screen owns
// the clock. Every timer belongs to the phase that started it and is cleared when the
// phase changes or the screen unmounts, so no stale timer can fire into a later phase.
// On a decisive round the winner's special (src/fx/specials.tsx) plays over the impact,
// and a perfect win ends in the player's finisher (src/fx/finishers.tsx).
// The opponent's moves come from a RoundAuthority (src/game/authority.ts): the bot in the
// browser for guests, or the play function on the server for a ranked match.
import { useEffect, useId, useReducer, useRef, useState, type CSSProperties } from 'react';
import { RoundRefused, type RoundAuthority } from '../game/authority';
import { MAX_HEALTH, PICK_SECONDS, matchResult, roundsLost, roundsWon, type MatchResult, type MatchState } from '../game/engine';
import type { Fighter } from '../game/fighter';
import { canPick, shownMoves, startRounds, step, type RoundState } from '../game/round';
import { MOVES, MOVE_NAME, type Move } from '../game/types';
import { PUMP_TOTAL_MS, RIG, poseForMove, type ArmState, type RosterEntry } from '../fighters/rig';
import { FINISHER_TIMING, Finisher } from '../fx/finishers';
import { SPECIAL_TIMING, SpecialFx } from '../fx/specials';
import { HandIcon, PixelFighter, STAGE_PX, StageLayer } from '../pixel/PixelArt';
import { seamPaths } from '../pixel/seam';
import { stageById } from '../stages';
import { useFocusHeading } from './useFocusHeading';
import './arena.css';

/**
 * Phase lengths in ms. Pumping takes PUMP_TOTAL_MS from the rig. The impact has three
 * beats (SPECIAL_TIMING): the special flies, it lands, the winner raises an arm.
 */
export const ARENA_TIMING = Object.freeze({ intro: 1100, reveal: 900, impact: 1200, over: 1900 });

export { MOVE_NAME };
/** The chant over the three pumps. "Shoot!" lands on the reveal. */
const PUMP_CALLOUTS = ['Rock', 'Paper', 'Scissors'] as const;
/** 1, 2, 3, or the first letter of each throw. */
const KEYS: Readonly<Record<string, Move>> = Object.freeze({ '1': 'strike', '2': 'guard', '3': 'grapple', r: 'strike', p: 'guard', s: 'grapple' });
const KEY_HINT: Readonly<Record<Move, string>> = Object.freeze({ strike: '1 R', guard: '2 P', grapple: '3 S' });

/** The split between the two home stages, in stage pixels. */
const SEAM_PATHS = seamPaths(STAGE_PX.w, STAGE_PX.h);

export type ArenaProps = Readonly<{
  player: RosterEntry;
  opponent: RosterEntry;
  /** The bot's generated handle, always shown with a CPU tag (review R3). */
  opponentHandle: string;
  /** Who decides the opponent's moves: the bot in the browser, or the server. */
  authority: RoundAuthority;
  /** A match picked up part-way (a reloaded ranked match). Starts fresh when absent. */
  resumeFrom?: MatchState;
  /** Shown under the round: "Ranked" or "Unranked: not saved". Nothing when absent. */
  modeLabel?: string;
  onFinish: (result: MatchResult) => void;
  /** Leave a match that can't go on (the server refused a throw). */
  onLeave?: () => void;
}>;

type Side = 'player' | 'opponent';

export function Arena({ player, opponent, opponentHandle, authority, resumeFrom, modeLabel, onFinish, onLeave }: ArenaProps) {
  const [state, dispatch] = useReducer(step, resumeFrom, (m?: MatchState) => startRounds(m));
  // The opponent's move for throw n, once the authority has answered. Kept out of rendered
  // state until the throw (review R4). `answered` re-runs the effects that wait on it.
  const answer = useRef<{ n: number; pick: Move; move: Move } | null>(null);
  const [answered, setAnswered] = useState(0);
  // A throw the authority couldn't answer, and retries of it. `refused` means retrying
  // won't help: the match can't go on.
  const [failure, setFailure] = useState<{ n: number; message: string; refused: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  // Beats within a phase: the three pumps, or the impact's three beats. A beat belongs to
  // one phase of one exchange, so a phase always starts on beat 0, even on its first frame.
  const [beatAt, setBeatAt] = useState({ key: '', n: 0 });
  const beatKey = `${state.phase}:${state.throws}`;
  const beat = beatAt.key === beatKey ? beatAt.n : 0;
  // The two fighters' boxes, for placing the special, and the exchange whose special has finished.
  const playerBox = useRef<HTMLDivElement>(null);
  const opponentBox = useRef<HTMLDivElement>(null);
  const [specialDone, setSpecialDone] = useState(-1);
  const [secondsLeft, setSecondsLeft] = useState(PICK_SECONDS);
  const heading = useFocusHeading<HTMLHeadingElement>();
  const clipId = `seam${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const latest = useRef({ authority, onFinish, state });
  latest.current = { authority, onFinish, state };
  // The match result goes out once, whichever ends the match first: the over beat's
  // timer, the finisher, a skip, or the finisher's fallback timer.
  const finished = useRef(false);
  const finishMatch = useRef(() => {
    if (finished.current) return;
    finished.current = true;
    latest.current.onFinish(matchResult(latest.current.state.match));
  }).current;

  // Phase clock: one timer set per phase.
  useEffect(() => {
    const timers: number[] = [];
    const at = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
    const key = `${state.phase}:${state.throws}`;
    const setBeat = (n: number) => setBeatAt({ key, n });
    switch (state.phase) {
      case 'intro':
        at(ARENA_TIMING.intro, () => dispatch({ type: 'begin' }));
        break;
      case 'pumping':
        at(RIG.pump.ms, () => setBeat(1));
        at(RIG.pump.ms * 2, () => setBeat(2));
        at(PUMP_TOTAL_MS, () => {
          // Throw if the answer is in; otherwise hold until it is.
          const a = answer.current;
          const s = latest.current.state;
          if (a && a.n === s.throws + 1 && a.pick === s.pick) dispatch({ type: 'throw', opponent: a.move });
          else dispatch({ type: 'stall' });
        });
        break;
      case 'reveal':
        at(ARENA_TIMING.reveal, () => dispatch({ type: 'revealed' }));
        break;
      case 'impact':
        at(SPECIAL_TIMING.contact, () => setBeat(1));
        at(SPECIAL_TIMING.raise, () => setBeat(2));
        at(ARENA_TIMING.impact, () => dispatch({ type: 'impactDone' }));
        break;
      case 'over':
        at(ARENA_TIMING.over, finishMatch);
        break;
      case 'finisher':
        // The finisher ends the match itself; this only stands in if it never could.
        at(FINISHER_TIMING.end + 3000, finishMatch);
        break;
    }
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [state.phase, state.throws, finishMatch]);

  // The opponent commits from completed exchanges only, as the picking phase opens,
  // then "thinks" for its delay before locking in.
  useEffect(() => {
    if (state.phase !== 'picking') return;
    let live = true;
    let timer = 0;
    const a = latest.current.authority;
    const started = performance.now();
    const delay = a.thinkingDelayMs();
    a.open(state.match.history).then(() => {
      if (!live) return;
      timer = window.setTimeout(() => dispatch({ type: 'opponentReady' }), Math.max(0, delay - (performance.now() - started)));
    });
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [state.phase, state.match.history]);

  // The pick goes to the authority as soon as it is made, so the answer has the whole of
  // the pumps to come back. Asking again for the same throw is safe: it gets the same answer.
  // Only a pick for the exchange in play counts: once thrown, the old pick stays in state
  // until the next round begins, and must not go out again as the next throw.
  const pendingPick = state.phase === 'picking' || state.phase === 'pumping' || state.phase === 'awaiting' ? state.pick : null;
  useEffect(() => {
    if (pendingPick === null) return;
    const n = state.throws + 1;
    if (answer.current?.n === n) return;
    let live = true;
    setFailure(null);
    latest.current.authority.play(n, pendingPick, state.auto).then(
      (a) => {
        if (!live) return;
        answer.current = { n, pick: pendingPick, move: a.opponent };
        setAnswered(n);
      },
      (e: unknown) => {
        if (live) setFailure({ n, message: e instanceof Error ? e.message : String(e), refused: e instanceof RoundRefused });
      },
    );
    return () => {
      live = false;
    };
  }, [pendingPick, state.throws, state.auto, attempt]);

  // A late answer: the pumps are over and the fighters are holding for it.
  useEffect(() => {
    const a = answer.current;
    if (state.phase === 'awaiting' && a && a.n === state.throws + 1 && a.pick === state.pick) dispatch({ type: 'throw', opponent: a.move });
  }, [state.phase, state.throws, state.pick, answered]);

  // The pick timer: runs until the player picks, then the engine picks for them.
  useEffect(() => {
    if (state.phase !== 'picking' || state.pick !== null) return;
    const deadline = performance.now() + PICK_SECONDS * 1000;
    setSecondsLeft(PICK_SECONDS);
    const tick = window.setInterval(() => {
      setSecondsLeft(Math.max(0, Math.ceil((deadline - performance.now()) / 1000)));
    }, 100);
    const expire = window.setTimeout(() => dispatch({ type: 'timeout', move: latest.current.authority.autoMove() }), PICK_SECONDS * 1000);
    return () => {
      window.clearInterval(tick);
      window.clearTimeout(expire);
    };
  }, [state.phase, state.pick]);

  // Keys 1, 2 and 3. The state machine ignores them outside the picking phase.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      const move = KEYS[e.key.toLowerCase()];
      if (move) dispatch({ type: 'pick', move });
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  const view = arenaView(state, beat, opponentHandle, { player: player.fighter.special.label, opponent: opponent.fighter.special.label }, player.fighter.finisher.label);
  const boxes = { player: playerBox, opponent: opponentBox };
  const playerStage = stageById(player.fighter.stageId);
  const opponentStage = stageById(opponent.fighter.stageId);
  const pickable = canPick(state);
  // Counts down while picking, holds through the pumps, then resets for the next round.
  const timerValue = state.phase === 'picking' || state.phase === 'pumping' || state.phase === 'awaiting' ? secondsLeft : PICK_SECONDS;

  return (
    <main className="arena" data-phase={state.phase}>
      <h1 className="sr-only" ref={heading} tabIndex={-1}>
        {player.fighter.name} versus {opponent.fighter.name}, CPU {opponentHandle}. Best of five.
      </h1>
      <header className="hud">
        <HudSide side="left" fighter={player.fighter} tag="You" health={view.health.player} ready={state.pick !== null} phase={state.phase} />
        <div className="hud-center">
          <p className="hud-round">{view.roundLabel}</p>
          {modeLabel ? <p className="hud-mode">{modeLabel}</p> : null}
          <div
            className={['hud-timer', state.phase === 'picking' ? 'hud-timer--on' : '', state.pick && state.phase === 'picking' ? 'hud-timer--held' : '', state.phase === 'picking' || state.phase === 'pumping' ? '' : 'hud-timer--idle', state.phase === 'picking' && !state.pick && secondsLeft <= 2 ? 'hud-timer--low' : ''].filter(Boolean).join(' ')}
          >
            <span role="timer" aria-label={`${timerValue} seconds to pick`}>
              {timerValue}
            </span>
            <i key={state.throws} style={{ '--pick-s': `${PICK_SECONDS}s` } as CSSProperties} />
          </div>
        </div>
        <HudSide
          side="right"
          fighter={opponent.fighter}
          tag={`CPU · ${opponentHandle}`}
          health={view.health.opponent}
          ready={state.opponentReady}
          phase={state.phase}
        />
      </header>

      <section className="arena-stage" aria-label={`${playerStage.name} meets ${opponentStage.name}`}>
        <div className="arena-frame">
          {/* The camera: everything a finisher pushes in on. Unmoved until then. */}
          <div className="arena-camera" data-finisher-camera="">
            {/* Both stages and the seam in one 320×180 pixel space, so they share a pixel grid. */}
            <svg
              className="arena-world"
              data-finisher-stage=""
              viewBox={`0 0 ${STAGE_PX.w} ${STAGE_PX.h}`}
              preserveAspectRatio="xMidYMid slice"
              shapeRendering="crispEdges"
              aria-hidden="true"
              focusable="false"
            >
              <defs>
                <clipPath id={`${clipId}-l`}>
                  <path d={SEAM_PATHS.left} />
                </clipPath>
                <clipPath id={`${clipId}-r`}>
                  <path d={SEAM_PATHS.right} />
                </clipPath>
              </defs>
              <StageLayer stageId={playerStage.id} clipPath={`url(#${clipId}-l)`} />
              <StageLayer stageId={opponentStage.id} clipPath={`url(#${clipId}-r)`} />
              <g key={state.throws} className={state.phase === 'reveal' ? 'arena-seam seam-flash' : 'arena-seam'}>
                <path className="seam-line" d={SEAM_PATHS.line} />
                <path className="seam-glow" d={SEAM_PATHS.flash} />
              </g>
            </svg>

            {(['player', 'opponent'] as const).map((side) => {
              const entry = side === 'player' ? player : opponent;
              const move = view.shown[side];
              return (
                <div key={side} ref={boxes[side]} className={`arena-fighter arena-fighter--${side}${view.hit === side ? ' arena-fighter--hit' : ''}`}>
                  <PixelFighter
                    entry={entry}
                    side={side === 'player' ? 'left' : 'right'}
                    pose={move ? poseForMove(move) : 'fist'}
                    state={view.arm[side]}
                  />
                  {move && (
                    <p className="arena-pick" data-side={side}>
                      {MOVE_NAME[move]}
                      {side === 'player' && state.last?.playerAuto ? <small>auto</small> : null}
                    </p>
                  )}
                </div>
              );
            })}

            {/* The winner's special, from the impact until its last frame. */}
            {state.phase === 'impact' && view.winner && specialDone !== state.throws ? (
              <SpecialFx
                key={state.throws}
                winnerId={(view.winner === 'player' ? player : opponent).fighter.id}
                loserId={(view.winner === 'player' ? opponent : player).fighter.id}
                from={view.winner === 'player' ? 'left' : 'right'}
                winnerRef={boxes[view.winner]}
                loserRef={boxes[view.winner === 'player' ? 'opponent' : 'player']}
                onDone={() => setSpecialDone(state.throws)}
              />
            ) : null}
          </div>

          {/* A perfect win: the player's finisher, then the result screen. */}
          {state.phase === 'finisher' ? (
            <Finisher
              winner={{ id: player.fighter.id, box: playerBox }}
              loser={{ id: opponent.fighter.id, box: opponentBox }}
              onComplete={finishMatch}
            />
          ) : null}

          {/* The server stopped answering: the same throw can be sent again safely. Or it
              refused the throw, and the match can't go on. */}
          {failure && !failure.refused ? (
            <div className="arena-failure" role="alert">
              <p>Connection lost. Your throw is safe: sending it again gets the same answer.</p>
              <button type="button" className="btn" onClick={() => setAttempt((n) => n + 1)}>
                Try again
              </button>
            </div>
          ) : null}
          {failure?.refused ? (
            <div className="arena-failure" role="alert">
              <p>This match can't go on. {failure.message}</p>
              {onLeave ? (
                <button type="button" className="btn" onClick={onLeave}>
                  Leave match
                </button>
              ) : null}
            </div>
          ) : null}

          <p key={view.callout} className="arena-callout" aria-hidden="true">
            {view.note ? <small className="arena-callout-note">{view.note}</small> : null}
            {view.callout}
          </p>
        </div>
      </section>

      <p className="arena-status" role="status" aria-live="polite">
        {view.status}
      </p>

      <nav className="throws" aria-label="Your throw">
        {MOVES.map((m, i) => (
          <button
            key={m}
            type="button"
            className="throw-btn"
            // aria-disabled, not disabled: a disabled button would drop keyboard focus every round.
            aria-disabled={!pickable}
            aria-pressed={state.pick === m}
            aria-keyshortcuts={KEY_HINT[m]}
            onClick={() => dispatch({ type: 'pick', move: m })}
          >
            <HandIcon pose={poseForMove(m)} fighterId={player.fighter.id} className="throw-icon" />
            <span className="throw-name">{MOVE_NAME[m]}</span>
            <kbd>{i + 1}</kbd>
          </button>
        ))}
      </nav>
    </main>
  );
}

/* --------------------------------------------------------------- the HUD */

function HudSide(props: { side: 'left' | 'right'; fighter: Fighter; tag: string; health: number; ready: boolean; phase: RoundState['phase'] }) {
  const { side, fighter, tag, health, ready, phase } = props;
  const name = fighter.name;
  return (
    <div className={`hud-side hud-side--${side}`}>
      {/* CSS shows one of the two: the short name on narrow screens. */}
      <p className="hud-name">
        <span className="hud-name-full">{name}</span>
        <span className="hud-name-short">{fighter.shortName}</span>
      </p>
      <p className="hud-tag">
        {tag}
        {phase === 'picking' ? <span className="hud-ready">{ready ? 'Locked in' : 'Picking'}</span> : null}
      </p>
      <HealthBar side={side} health={health} label={`${name}: ${health} of ${MAX_HEALTH} health`} />
    </div>
  );
}

/**
 * Three segments. The one nearest the centre goes first on both sides, so the two
 * bars always drain toward the middle together (the prototype drained them unevenly).
 */
export function HealthBar({ side, health, label }: { side: 'left' | 'right'; health: number; label: string }) {
  return (
    <div className={`hp hp--${side}`} role="img" aria-label={label}>
      {Array.from({ length: MAX_HEALTH }, (_, i) => (
        // i = 0 is the segment nearest the centre.
        <span key={i} className="hp-seg" data-seg={i} data-lost={i < MAX_HEALTH - health}>
          <span className="hp-fill" />
        </span>
      ))}
    </div>
  );
}

/* ---------------------------------------------------------- derived view */

export type ArenaView = Readonly<{
  shown: { player: Move | null; opponent: Move | null };
  arm: Record<Side, ArmState>;
  /** Who won the exchange, once the impact starts. */
  winner: Side | null;
  /** Who is hit: the loser, from the moment the special lands. */
  hit: Side | null;
  callout: string;
  /** A smaller line over the callout: the special's name during the impact. */
  note: string;
  status: string;
  roundLabel: string;
  /** Health as the HUD should draw it: a lost segment breaks at the impact, not the throw. */
  health: Record<Side, number>;
}>;

/**
 * Everything the arena draws, from the round state alone. Pure, so it can be tested.
 * `beat` counts the pumps while pumping, and during the impact: 0 while the special
 * flies, 1 once it has landed, 2 once the winner raises an arm. `specials` names each
 * side's special for the callout and the status line, and `finisher` the player's
 * finisher, for the status line while it plays.
 */
export function arenaView(state: RoundState, beat: number, handle: string, specials?: Readonly<Record<Side, string>>, finisher?: string): ArenaView {
  const { phase, match, last, pick } = state;
  const shown = shownMoves(state);
  const decisive = last !== null && last.outcome !== 'tie';
  const decided = decisive && (phase === 'impact' || phase === 'over' || phase === 'finisher');
  const winner: Side | null = decided ? (last.outcome === 'win' ? 'player' : 'opponent') : null;
  // The special is in the air until beat 1: the throw is still out on both sides.
  const flying = phase === 'impact' && beat < 1;
  const armFor = (side: Side): ArmState => {
    if (phase === 'pumping' || phase === 'awaiting') return 'pump';
    if (phase === 'reveal') return 'throw';
    // The finisher moves the winner's arm itself, from rest.
    if (phase === 'finisher') return 'rest';
    if (winner && phase === 'impact') return winner === side ? (beat >= 2 ? 'win' : 'throw') : flying ? 'throw' : 'rest';
    if (winner) return winner === side ? 'win' : 'rest';
    return 'rest';
  };
  // The engine scores the exchange at the throw, but the screen holds the old round
  // number until the impact, so the reveal doesn't give the result away, and the old
  // health until the special lands.
  const pending = phase === 'reveal' && decisive;
  const held = decisive && (pending || flying);
  const health = {
    player: match.playerHealth + (held && last.outcome === 'loss' ? 1 : 0),
    opponent: match.opponentHealth + (held && last.outcome === 'win' ? 1 : 0),
  };
  const showingThrow = decisive && (phase === 'reveal' || phase === 'impact');
  const round = showingThrow && match.status === 'playing' ? match.round - 1 : match.round;
  const won = pending ? roundsWon(match) - (last.outcome === 'win' ? 1 : 0) : roundsWon(match);
  const lost = pending ? roundsLost(match) - (last.outcome === 'loss' ? 1 : 0) : roundsLost(match);
  const score = `${won}–${lost}`;
  // Final when both are down to one, or, while a throw shows, when it took one of them to none.
  const finalRound = showingThrow ? match.playerHealth + match.opponentHealth === 1 : match.playerHealth === 1 && match.opponentHealth === 1;
  const roundLabel = phase === 'over' || phase === 'finisher' ? 'Match over' : finalRound ? 'Final round' : `Round ${round}`;
  const autoNote = state.auto && pick ? `Time's up: the engine threw ${MOVE_NAME[pick]} for you.` : '';

  let callout = '';
  let note = '';
  let status = '';
  switch (phase) {
    case 'intro':
      if (last?.outcome === 'tie') {
        callout = 'Draw';
        status = `Draw: both threw ${MOVE_NAME[last.player]}. ${roundLabel} again.`;
      } else {
        callout = roundLabel;
        status = `${roundLabel}. You ${score}.`;
      }
      break;
    case 'picking':
      callout = pick ? '' : 'Pick';
      status = autoNote || (pick ? `Locked in ${MOVE_NAME[pick]}. Waiting for ${handle}.` : 'Pick rock, paper or scissors. Keys 1, 2 and 3 (or R, P and S) work too.');
      break;
    case 'pumping':
      callout = PUMP_CALLOUTS[Math.min(beat, 2)] ?? '';
      status = autoNote || 'Both locked in.';
      break;
    case 'awaiting':
      // The fighters hold at the end of the pumps until the server answers.
      callout = '…';
      status = 'Waiting for the server.';
      break;
    case 'reveal':
      callout = 'Shoot!';
      if (last) status = `You threw ${MOVE_NAME[last.player]}${last.playerAuto ? ' (picked for you)' : ''}. ${handle} threw ${MOVE_NAME[last.opponent]}.`;
      break;
    case 'impact': {
      // The callout says CPU, not the handle: a long handle would wrap on a phone.
      callout = winner === 'player' ? 'You score' : 'CPU scores';
      note = (winner && specials?.[winner]) ?? '';
      const result = `${winner === 'player' ? 'You win' : `${handle} wins`} the round. You ${score}.`;
      status = note ? `${note} lands. ${result}` : result;
      break;
    }
    case 'over': {
      // A perfect win never gets here: it goes to the finisher.
      const won = match.status === 'won';
      callout = won ? 'You win' : 'You lose';
      status = `You ${won ? 'win' : 'lose'} the match ${score}.`;
      break;
    }
    case 'finisher':
      // The finisher shows PERFECT and its name itself.
      status = `Perfect! ${finisher ? `${finisher}. ` : ''}You win the match ${score}. Press any key or tap to skip.`;
      break;
  }
  const loser: Side | null = winner ? (winner === 'player' ? 'opponent' : 'player') : null;
  return {
    shown,
    arm: { player: armFor('player'), opponent: armFor('opponent') },
    winner,
    hit: flying || phase === 'finisher' ? null : loser,
    callout,
    note,
    status,
    roundLabel,
    health,
  };
}
