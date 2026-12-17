// What the arena shows in each phase, from the pure view function, plus one server
// render of the screen itself. The timing is checked end to end in e2e/.
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { LocalAuthority } from '../game/authority';
import { createMatch } from '../game/engine';
import { startRounds, step, type RoundEvent, type RoundState } from '../game/round';
import type { Move } from '../game/types';
import { entryById } from '../fighters';
import { Arena, arenaView } from './Arena';

const HANDLE = 'NeonFox_94';

function run(state: RoundState, ...events: RoundEvent[]): RoundState {
  return events.reduce(step, state);
}

/** Play one exchange from the intro up to the reveal. */
function toReveal(state: RoundState, player: Move, opponent: Move): RoundState {
  return run(state, { type: 'begin' }, { type: 'pick', move: player }, { type: 'opponentReady' }, { type: 'throw', opponent });
}

/** Play one decisive exchange all the way back to the next intro (or the end). */
function playRound(state: RoundState, player: Move, opponent: Move): RoundState {
  return run(toReveal(state, player, opponent), { type: 'revealed' }, { type: 'impactDone' });
}

describe('arenaView', () => {
  it('shows closed fists and no pick names until the throw (review R4)', () => {
    let s = startRounds();
    expect(arenaView(s, 0, HANDLE).shown).toEqual({ player: null, opponent: null });
    s = run(s, { type: 'begin' }, { type: 'pick', move: 'grapple' });
    const picking = arenaView(s, 0, HANDLE);
    expect(picking.shown).toEqual({ player: null, opponent: null });
    expect(picking.status).toContain('Locked in Scissors');
    s = step(s, { type: 'opponentReady' });
    for (const beat of [0, 1, 2]) {
      const pumping = arenaView(s, beat, HANDLE);
      expect(pumping.shown).toEqual({ player: null, opponent: null });
      expect(pumping.arm).toEqual({ player: 'pump', opponent: 'pump' });
    }
    const reveal = arenaView(step(s, { type: 'throw', opponent: 'strike' }), 0, HANDLE);
    expect(reveal.shown).toEqual({ player: 'grapple', opponent: 'strike' });
    expect(reveal.arm).toEqual({ player: 'throw', opponent: 'throw' });
  });

  it('calls the three pumps in order', () => {
    const s = run(startRounds(), { type: 'begin' }, { type: 'pick', move: 'guard' }, { type: 'opponentReady' });
    expect([0, 1, 2].map((b) => arenaView(s, b, HANDLE).callout)).toEqual(['Rock', 'Paper', 'Scissors']);
  });

  it('holds the round number, score and health until the impact', () => {
    const reveal = toReveal(startRounds(), 'guard', 'strike'); // guard beats strike
    const atReveal = arenaView(reveal, 0, HANDLE);
    expect(reveal.match.opponentHealth).toBe(2); // the engine has already scored it
    expect(atReveal.health).toEqual({ player: 3, opponent: 3 });
    expect(atReveal.roundLabel).toBe('Round 1');
    expect(atReveal.hit).toBeNull();

    const impact = step(reveal, { type: 'revealed' });
    // Beat 0: the special is in the air. Both throws are still out, and nobody is hit yet.
    const flying = arenaView(impact, 0, HANDLE);
    expect(flying.winner).toBe('player');
    expect(flying.health).toEqual({ player: 3, opponent: 3 });
    expect(flying.hit).toBeNull();
    expect(flying.arm).toEqual({ player: 'throw', opponent: 'throw' });
    expect(flying.roundLabel).toBe('Round 1');
    expect(flying.callout).toBe('You score');
    expect(flying.status).toBe('You win the round. You 1–0.');
    // Beat 1: it lands. The loser is hit, drops the throw and loses a segment.
    const atImpact = arenaView(impact, 1, HANDLE);
    expect(atImpact.health).toEqual({ player: 3, opponent: 2 });
    expect(atImpact.roundLabel).toBe('Round 1');
    expect(atImpact.hit).toBe('opponent');
    expect(atImpact.arm).toEqual({ player: 'throw', opponent: 'rest' });
    // Beat 2: the winner raises an arm.
    expect(arenaView(impact, 2, HANDLE).arm).toEqual({ player: 'win', opponent: 'rest' });
    // The status line never changes within the impact, so it is announced once.
    expect(new Set([0, 1, 2].map((b) => arenaView(impact, b, HANDLE).status)).size).toBe(1);

    const lostImpact = arenaView(step(toReveal(startRounds(), 'strike', 'guard'), { type: 'revealed' }), 1, HANDLE);
    expect(lostImpact.callout).toBe('CPU scores');
    expect(lostImpact.status).toBe(`${HANDLE} wins the round. You 0–1.`);
    expect(lostImpact.hit).toBe('player');
    expect(lostImpact.health).toEqual({ player: 2, opponent: 3 });

    const next = arenaView(step(impact, { type: 'impactDone' }), 0, HANDLE);
    expect(next.roundLabel).toBe('Round 2');
    expect(next.status).toBe('Round 2. You 1–0.');
  });

  it("names the winner's special during the impact, and only then", () => {
    const specials = { player: 'Rising Sun', opponent: 'Eight Limbs' };
    const reveal = toReveal(startRounds(), 'guard', 'strike');
    expect(arenaView(reveal, 0, HANDLE, specials).note).toBe('');
    const won = arenaView(step(reveal, { type: 'revealed' }), 0, HANDLE, specials);
    expect(won.note).toBe('Rising Sun');
    expect(won.status).toBe('Rising Sun lands. You win the round. You 1–0.');
    const lost = arenaView(step(toReveal(startRounds(), 'strike', 'guard'), { type: 'revealed' }), 0, HANDLE, specials);
    expect(lost.note).toBe('Eight Limbs');
    expect(lost.status).toBe(`Eight Limbs lands. ${HANDLE} wins the round. You 0–1.`);
    // A tie has no winner, so no special.
    const tie = arenaView(step(toReveal(startRounds(), 'strike', 'strike'), { type: 'revealed' }), 0, HANDLE, specials);
    expect(tie.note).toBe('');
    expect(tie.winner).toBeNull();
  });

  it('replays a tie as the same round', () => {
    const reveal = toReveal(startRounds(), 'strike', 'strike');
    expect(arenaView(reveal, 0, HANDLE).roundLabel).toBe('Round 1');
    expect(arenaView(reveal, 0, HANDLE).health).toEqual({ player: 3, opponent: 3 });
    const intro = arenaView(step(reveal, { type: 'revealed' }), 0, HANDLE);
    expect(intro.callout).toBe('Draw');
    expect(intro.status).toBe('Draw: both threw Rock. Round 1 again.');
    expect(intro.hit).toBeNull();
  });

  it('names the final round, and only says the match is over once the impact has played', () => {
    let s = startRounds(createMatch());
    s = playRound(s, 'guard', 'strike'); // 1–0
    s = playRound(s, 'strike', 'guard'); // 1–1
    s = playRound(s, 'grapple', 'guard'); // 2–1
    s = playRound(s, 'guard', 'grapple'); // 2–2
    expect(arenaView(s, 0, HANDLE).roundLabel).toBe('Final round');

    const reveal = toReveal(s, 'strike', 'grapple');
    expect(arenaView(reveal, 0, HANDLE).roundLabel).toBe('Final round');
    expect(arenaView(reveal, 0, HANDLE).status).not.toMatch(/win|lose/i);
    const impact = step(reveal, { type: 'revealed' });
    for (const beat of [0, 1, 2]) expect(arenaView(impact, beat, HANDLE).roundLabel).toBe('Final round');
    expect(arenaView(impact, 0, HANDLE).health).toEqual({ player: 1, opponent: 1 });
    expect(arenaView(impact, 1, HANDLE).health).toEqual({ player: 1, opponent: 0 });

    const over = arenaView(step(impact, { type: 'impactDone' }), 0, HANDLE);
    expect(over.roundLabel).toBe('Match over');
    expect(over.callout).toBe('You win');
    expect(over.status).toBe('You win the match 3–2.');
  });

  it('hands a 3–0 win to the finisher, which shows PERFECT itself', () => {
    let s = startRounds();
    s = playRound(s, 'guard', 'strike');
    s = playRound(s, 'guard', 'strike');
    s = playRound(s, 'guard', 'strike');
    expect(s.phase).toBe('finisher');
    const view = arenaView(s, 0, HANDLE, { player: 'Rising Sun', opponent: 'Eight Limbs' }, 'Thousand Fists');
    expect(view.callout).toBe('');
    expect(view.roundLabel).toBe('Match over');
    expect(view.winner).toBe('player');
    // The finisher moves the winner's arm itself, from rest; no pick tags, no hit shake.
    expect(view.arm).toEqual({ player: 'rest', opponent: 'rest' });
    expect(view.shown).toEqual({ player: null, opponent: null });
    expect(view.hit).toBeNull();
    expect(view.health).toEqual({ player: 3, opponent: 0 });
    expect(view.status).toBe('Perfect! Thousand Fists. You win the match 3–0. Press any key or tap to skip.');
  });

  it('says when the timer picked for the player', () => {
    const s = run(startRounds(), { type: 'begin' }, { type: 'timeout', move: 'strike' });
    expect(arenaView(s, 0, HANDLE).status).toBe("Time's up: the engine threw Rock for you.");
    const reveal = arenaView(run(s, { type: 'opponentReady' }, { type: 'throw', opponent: 'guard' }), 0, HANDLE);
    expect(reveal.status).toBe(`You threw Rock (picked for you). ${HANDLE} threw Paper.`);
  });
});

describe('<Arena>', () => {
  const html = renderToStaticMarkup(
    <Arena
      player={entryById('rei')}
      opponent={entryById('nok')}
      opponentHandle={HANDLE}
      authority={new LocalAuthority({ chooseMove: () => 'guard' }, () => 0.5)}
      onFinish={() => {}}
    />,
  );

  it('labels the bot as a CPU wherever its handle appears (review R3)', () => {
    expect(html).toContain(`CPU · ${HANDLE}`);
    expect(html).toContain(`CPU ${HANDLE}. Best of five.`);
  });

  it('starts with full health bars, the round-one callout and three throw buttons', () => {
    expect(html.match(/data-lost="false"/g)).toHaveLength(6);
    expect(html).toContain('Rei Tamura: 3 of 3 health');
    expect(html).toContain('>Round 1<');
    expect(html.match(/class="throw-btn"/g)).toHaveLength(3);
    expect(html).toContain('aria-keyshortcuts="1 R"');
    expect(html).toMatch(/Rock.*Paper.*Scissors/);
  });

  it('keeps the throw buttons focusable while they are inactive', () => {
    expect(html).not.toMatch(/<button[^>]* disabled/);
    expect(html.match(/aria-disabled="true"/g)).toHaveLength(3);
  });
});
