// The arena: two home stages split on a diagonal, the HUD, and the round loop.
// The pure state machine in game/round.ts decides what may happen; this screen owns
// the clock. Every timer belongs to the phase that started it and is cleared when the
// phase changes or the screen unmounts, so no stale timer can fire into a later phase.
import { useEffect, useId, useReducer, useRef, useState, type CSSProperties } from 'react';
import { MAX_HEALTH, PICK_SECONDS, autoMove, matchResult, roundsLost, roundsWon, type MatchResult, type Opponent } from '../game/engine';
import type { Fighter } from '../game/fighter';
import { canPick, shownMoves, startRounds, step, type RoundState } from '../game/round';
import { MOVES, MOVE_NAME, type Move, type Rng } from '../game/types';
import { PUMP_TOTAL_MS, RIG, poseForMove, type ArmState, type RosterEntry } from '../fighters/rig';
import { HandIcon, PixelFighter, STAGE_PX, StageLayer } from '../pixel/PixelArt';
import { seamPaths } from '../pixel/seam';
import { stageById } from '../stages';
import { useFocusHeading } from './useFocusHeading';
import './arena.css';

/** Phase lengths in ms. Pumping takes PUMP_TOTAL_MS from the rig. */
export const ARENA_TIMING = Object.freeze({ intro: 1100, reveal: 900, impact: 1200, over: 1900 });

export { MOVE_NAME };
/** The chant over the three pumps. "Shoot!" lands on the reveal. */
const PUMP_CALLOUTS = ['Rock', 'Paper', 'Scissors'] as const;
/** 1, 2, 3, or the first letter of each throw. */
const KEYS: Readonly<Record<string, Move>> = Object.freeze({ '1': 'strike', '2': 'guard', '3': 'grapple', r: 'strike', p: 'guard', s: 'grapple' });
const KEY_HINT: Readonly<Record<Move, string>> = Object.freeze({ strike: '1 R', guard: '2 P', grapple: '3 S' });

/** The split between the two home stages, in stage pixels. */
const SEAM_PATHS = seamPaths(STAGE_PX.w, STAGE_PX.h);

export type ArenaBot = Opponent & { thinkingDelayMs?: () => number };

export type ArenaProps = Readonly<{
  player: RosterEntry;
  opponent: RosterEntry;
  /** The bot's generated handle, always shown with a CPU tag (review R3). */
  opponentHandle: string;
  bot: ArenaBot;
  /** Used when the pick timer runs out. */
  rng: Rng;
  onFinish: (result: MatchResult) => void;
}>;

type Side = 'player' | 'opponent';

export function Arena({ player, opponent, opponentHandle, bot, rng, onFinish }: ArenaProps) {
  const [state, dispatch] = useReducer(step, undefined, () => startRounds());
  // The bot's pick for this exchange. Kept out of rendered state until the throw (review R4).
  const opponentMove = useRef<Move | null>(null);
  const [beat, setBeat] = useState(0);
  const [secondsLeft, setSecondsLeft] = useState(PICK_SECONDS);
  const heading = useFocusHeading<HTMLHeadingElement>();
  const clipId = `seam${useId().replace(/[^a-zA-Z0-9]/g, '')}`;
  const latest = useRef({ bot, rng, onFinish, state });
  latest.current = { bot, rng, onFinish, state };

  // Phase clock: one timer set per phase.
  useEffect(() => {
    const timers: number[] = [];
    const at = (ms: number, fn: () => void) => timers.push(window.setTimeout(fn, ms));
    switch (state.phase) {
      case 'intro':
        at(ARENA_TIMING.intro, () => dispatch({ type: 'begin' }));
        break;
      case 'pumping':
        setBeat(0);
        at(RIG.pump.ms, () => setBeat(1));
        at(RIG.pump.ms * 2, () => setBeat(2));
        at(PUMP_TOTAL_MS, () => {
          const move = opponentMove.current;
          if (move) dispatch({ type: 'throw', opponent: move });
        });
        break;
      case 'reveal':
        at(ARENA_TIMING.reveal, () => dispatch({ type: 'revealed' }));
        break;
      case 'impact':
        at(ARENA_TIMING.impact, () => dispatch({ type: 'impactDone' }));
        break;
      case 'over':
        at(ARENA_TIMING.over, () => latest.current.onFinish(matchResult(latest.current.state.match)));
        break;
    }
    return () => timers.forEach((t) => window.clearTimeout(t));
  }, [state.phase]);

  // The opponent decides from completed exchanges only, as the picking phase opens,
  // then "thinks" for its delay before locking in.
  useEffect(() => {
    if (state.phase !== 'picking') return;
    let live = true;
    let timer = 0;
    opponentMove.current = null;
    const { bot: b, rng: r } = latest.current;
    const started = performance.now();
    const delay = b.thinkingDelayMs?.() ?? 0;
    Promise.resolve()
      .then(() => b.chooseMove(state.match.history))
      .catch(() => autoMove(r)) // a networked opponent that fails still throws something
      .then((move) => {
        if (!live) return;
        opponentMove.current = move;
        timer = window.setTimeout(() => dispatch({ type: 'opponentReady' }), Math.max(0, delay - (performance.now() - started)));
      });
    return () => {
      live = false;
      window.clearTimeout(timer);
    };
  }, [state.phase, state.match.history]);

  // The pick timer: runs until the player picks, then the engine picks for them.
  useEffect(() => {
    if (state.phase !== 'picking' || state.pick !== null) return;
    const deadline = performance.now() + PICK_SECONDS * 1000;
    setSecondsLeft(PICK_SECONDS);
    const tick = window.setInterval(() => {
      setSecondsLeft(Math.max(0, Math.ceil((deadline - performance.now()) / 1000)));
    }, 100);
    const expire = window.setTimeout(() => dispatch({ type: 'timeout', move: autoMove(latest.current.rng) }), PICK_SECONDS * 1000);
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

  const view = arenaView(state, beat, opponentHandle);
  const playerStage = stageById(player.fighter.stageId);
  const opponentStage = stageById(opponent.fighter.stageId);
  const pickable = canPick(state);
  // Counts down while picking, holds through the pumps, then resets for the next round.
  const timerValue = state.phase === 'picking' || state.phase === 'pumping' ? secondsLeft : PICK_SECONDS;

  return (
    <main className="arena" data-phase={state.phase}>
      <h1 className="sr-only" ref={heading} tabIndex={-1}>
        {player.fighter.name} versus {opponent.fighter.name}, CPU {opponentHandle}. Best of five.
      </h1>
      <header className="hud">
        <HudSide side="left" fighter={player.fighter} tag="You" health={view.health.player} ready={state.pick !== null} phase={state.phase} />
        <div className="hud-center">
          <p className="hud-round">{view.roundLabel}</p>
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
          {/* Both stages and the seam in one 320×180 pixel space, so they share a pixel grid. */}
          <svg
            className="arena-world"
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
              <div key={side} className={`arena-fighter arena-fighter--${side}${view.hit === side ? ' arena-fighter--hit' : ''}`}>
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

          <p key={view.callout} className="arena-callout" aria-hidden="true">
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
  hit: Side | null;
  callout: string;
  status: string;
  roundLabel: string;
  /** Health as the HUD should draw it: a lost segment breaks at the impact, not the throw. */
  health: Record<Side, number>;
}>;

/** Everything the arena draws, from the round state alone. Pure, so it can be tested. */
export function arenaView(state: RoundState, beat: number, handle: string): ArenaView {
  const { phase, match, last, pick } = state;
  const shown = shownMoves(state);
  const decisive = last !== null && last.outcome !== 'tie';
  const decided = decisive && (phase === 'impact' || phase === 'over');
  const winner: Side | null = decided ? (last.outcome === 'win' ? 'player' : 'opponent') : null;
  const armFor = (side: Side): ArmState => {
    if (phase === 'pumping') return 'pump';
    if (phase === 'reveal') return 'throw';
    if (winner) return winner === side ? 'win' : 'rest';
    return 'rest';
  };
  // The engine scores the exchange at the throw, but the screen holds the old round
  // number and health until the impact, so the reveal doesn't give the result away.
  const pending = phase === 'reveal' && decisive;
  const health = {
    player: match.playerHealth + (pending && last.outcome === 'loss' ? 1 : 0),
    opponent: match.opponentHealth + (pending && last.outcome === 'win' ? 1 : 0),
  };
  const showingThrow = decisive && (phase === 'reveal' || phase === 'impact');
  const round = showingThrow && match.status === 'playing' ? match.round - 1 : match.round;
  const won = pending ? roundsWon(match) - (last.outcome === 'win' ? 1 : 0) : roundsWon(match);
  const lost = pending ? roundsLost(match) - (last.outcome === 'loss' ? 1 : 0) : roundsLost(match);
  const score = `${won}–${lost}`;
  const finalRound = showingThrow ? health.player + health.opponent === (pending ? 2 : 1) : health.player === 1 && health.opponent === 1;
  const roundLabel = phase === 'over' ? 'Match over' : finalRound ? 'Final round' : `Round ${round}`;
  const autoNote = state.auto && pick ? `Time's up: the engine threw ${MOVE_NAME[pick]} for you.` : '';

  let callout = '';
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
    case 'reveal':
      callout = 'Shoot!';
      if (last) status = `You threw ${MOVE_NAME[last.player]}${last.playerAuto ? ' (picked for you)' : ''}. ${handle} threw ${MOVE_NAME[last.opponent]}.`;
      break;
    case 'impact':
      // The callout says CPU, not the handle: a long handle would wrap on a phone.
      callout = winner === 'player' ? 'You score' : 'CPU scores';
      status = `${winner === 'player' ? 'You win' : `${handle} wins`} the round. You ${score}.`;
      break;
    case 'over': {
      const won = match.status === 'won';
      callout = won ? (match.playerHealth === MAX_HEALTH ? 'Perfect' : 'You win') : 'You lose';
      status = `You ${won ? 'win' : 'lose'} the match ${score}.`;
      break;
    }
  }
  return { shown, arm: { player: armFor('player'), opponent: armFor('opponent') }, hit: winner ? (winner === 'player' ? 'opponent' : 'player') : null, callout, status, roundLabel, health };
}
