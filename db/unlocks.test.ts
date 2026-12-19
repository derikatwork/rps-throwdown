// Milestone 8's check: "a fresh account owns exactly one fighter, and each of the seven
// unlock conditions fires when its condition is met and not before."
//
// Each test records matches for a fresh account the way the play function does (with
// the service role, through record_match) and checks exactly which fighters every match
// unlocks. The rules are evaluated by the database after each match; the browser has no
// say in them.
import { describe, expect, it } from 'vitest';
import { asService, player, rest, type Player } from './support';

const win = { player: 'strike', opponent: 'grapple', outcome: 'win' };
const loss = { player: 'strike', opponent: 'guard', outcome: 'loss' };
const tie = { player: 'guard', opponent: 'guard', outcome: 'tie' };

/** Ways a match can go. Only a 3–0 win is perfect, and only a perfect lands a finisher. */
const M = {
  /** A 3–1 win: counts as a win, not a perfect. */
  win: { throws: [loss, win, win, win] },
  /** A 3–0 win. */
  perfect: { throws: [win, win, win] },
  /** A 3–0 win with ties in it: ties don't spoil a perfect. */
  perfectWithTies: { throws: [win, tie, win, tie, win] },
  /** A 0–3 loss. */
  loss: { throws: [loss, loss, loss] },
  /** Left at 2–0 up: a forfeit is a loss, however it stood. */
  forfeitAhead: { throws: [win, win], forfeit: true },
} as const;

type Outcome = (typeof M)[keyof typeof M];

/** Record one match and return the fighters it unlocked. */
async function play(p: Player, fighter: string, opponent: string, m: Outcome): Promise<unknown> {
  const r = await asService('record_match', {
    p_user: p.id,
    p_live_match: crypto.randomUUID(),
    p_fighter: fighter,
    p_opponent: opponent,
    p_handle: 'IronCrane_47',
    p_throws: m.throws,
    p_forfeit: 'forfeit' in m ? m.forfeit : false,
  });
  if (r.status !== 200) throw new Error(`record_match: ${r.status} ${r.text}`);
  return r.body;
}

/** Play the matches in order, checking what each one unlocks: [] for nothing. */
async function steps(p: Player, fighter: string, list: readonly (readonly [string, Outcome, readonly string[]])[]) {
  for (const [i, [opponent, m, unlocked]] of list.entries()) {
    expect(await play(p, fighter, opponent, m), `match ${i + 1}`).toEqual(unlocked);
  }
}

const owned = async (p: Player) =>
  ((await rest('unlocks?select=fighter_id&order=fighter_id', p.token)).body as { fighter_id: string }[]).map((u) => u.fighter_id);

describe('a fresh account', () => {
  it('owns exactly one fighter, its starter, and has no record yet', async () => {
    for (const starter of ['rei', 'nok', 'jiwoo'] as const) {
      const p = await player(starter);
      expect(await owned(p)).toEqual([starter]);
      expect((await rest('stats?select=wins', p.token)).body).toEqual([]);
      expect((await rest('matches?select=id', p.token)).body).toEqual([]);
    }
  });
});

describe('each unlock condition fires when it is met, and not before', () => {
  it('Rei: 2 wins, for an account that started with someone else', async () => {
    const p = await player('nok');
    await steps(p, 'nok', [
      ['ana', M.loss, []],
      ['ana', M.forfeitAhead, []],
      ['ana', M.win, []],
      ['ana', M.loss, []],
      ['ana', M.win, ['rei']],
    ]);
  });

  it('Nok: 3 wins, for an account that started with someone else', async () => {
    const p = await player('rei');
    await steps(p, 'rei', [
      ['ana', M.win, []],
      ['ana', M.loss, []],
      ['ana', M.win, []],
      ['ana', M.loss, []],
      ['ana', M.win, ['nok']],
    ]);
  });

  it('Ji-woo: 4 wins, for an account that started with someone else', async () => {
    // Rei first, so Nok (3 wins) fires on the way.
    const p = await player('rei');
    await steps(p, 'rei', [
      ['ana', M.win, []],
      ['ana', M.loss, []],
      ['ana', M.win, []],
      ['ana', M.loss, []],
      ['ana', M.win, ['nok']],
      ['ana', M.loss, []],
      ['ana', M.win, ['jiwoo']],
    ]);
  });

  it('Ana: 5 wins', async () => {
    const p = await player('jiwoo');
    await steps(p, 'jiwoo', [
      ['dmitri', M.win, []],
      ['dmitri', M.loss, []],
      ['dmitri', M.win, ['rei']],
      ['dmitri', M.loss, []],
      ['dmitri', M.win, ['nok']],
      ['dmitri', M.loss, []],
      ['dmitri', M.forfeitAhead, []],
      ['dmitri', M.win, []],
      ['dmitri', M.loss, []],
      ['dmitri', M.win, ['ana']],
    ]);
  });

  it('Mei Lin: a match won without losing a round', async () => {
    const p = await player('rei');
    await steps(p, 'rei', [
      ['ana', M.win, []], // 3–1: not perfect
      ['ana', M.loss, []], // 0–3 the wrong way round
      ['ana', M.forfeitAhead, []], // 2–0 up, then left
      ['ana', M.perfectWithTies, ['meilin']],
    ]);
  });

  it('Dmitri: 3 wins in a row, which a loss or a forfeit breaks', async () => {
    const p = await player('rei');
    await steps(p, 'rei', [
      ['ana', M.win, []],
      ['ana', M.win, []],
      ['ana', M.loss, []], // two in a row, broken
      ['ana', M.win, ['nok']],
      ['ana', M.win, ['jiwoo']],
      ['ana', M.forfeitAhead, []], // two in a row, broken again
      ['ana', M.win, ['ana']],
      ['ana', M.win, []],
      ['ana', M.win, ['dmitri']], // three in a row
    ]);
    expect((await rest('stats?select=best_streak,current_streak', p.token)).body).toEqual([{ best_streak: 3, current_streak: 3 }]);
  });

  it('Tetsuya: 5 finishers, which only perfect wins land', async () => {
    const p = await player('rei');
    await steps(p, 'rei', [
      ['ana', M.perfect, ['meilin']],
      ['ana', M.loss, []],
      ['ana', M.perfect, []],
      ['ana', M.loss, []],
      ['ana', M.win, ['nok']], // a 3–1 lands no finisher
      ['ana', M.loss, []],
      ['ana', M.perfect, ['jiwoo']],
      ['ana', M.loss, []],
      ['ana', M.perfectWithTies, ['ana']], // four finishers
      ['ana', M.loss, []],
      ['ana', M.perfect, ['tetsuya']],
    ]);
    expect((await rest('stats?select=finishers', p.token)).body).toEqual([{ finishers: 5 }]);
  });

  it('Ravi: a win over every other fighter, each counted once', async () => {
    // Rei never faces Rei, so "every other fighter" is the other seven.
    const p = await player('rei');
    await steps(p, 'rei', [
      ['nok', M.win, []],
      ['jiwoo', M.loss, []], // losing to one doesn't count
      ['jiwoo', M.win, []],
      ['ana', M.loss, []],
      ['ana', M.win, ['nok']],
      ['meilin', M.loss, []],
      ['meilin', M.win, ['jiwoo']],
      ['dmitri', M.loss, []],
      ['dmitri', M.win, ['ana']],
      ['tetsuya', M.loss, []],
      ['tetsuya', M.win, []],
      ['nok', M.loss, []],
      ['nok', M.win, []], // a second win over Nok: still six fighters beaten
      ['ravi', M.loss, []],
      ['ravi', M.forfeitAhead, []],
      ['ravi', M.win, ['ravi']], // the seventh
    ]);
    expect((await rest('stats?select=fighters_beaten', p.token)).body).toEqual([{ fighters_beaten: 7 }]);
  });

  it('Ravi, for a player of several fighters: seven different opponents beaten, with any of them (review QA-9)', async () => {
    // "Every other fighter" is counted over the player's whole record: each opponent
    // beaten once, whoever they played. A player of two fighters can beat each with the
    // other, so Ravi can unlock without Ravi ever being beaten. As built in milestone 7,
    // and kept: README, "Unlocking the roster".
    const p = await player('rei');
    await steps(p, 'rei', [
      ['nok', M.win, []],
      ['jiwoo', M.win, []],
      ['tetsuya', M.loss, []], // a loss now and then, so no streak unlocks Dmitri
      ['ana', M.win, ['nok']], // three wins
    ]);
    await steps(p, 'nok', [['rei', M.win, ['jiwoo']]]); // Nok beats Rei: four fighters beaten
    await steps(p, 'rei', [
      ['tetsuya', M.loss, []],
      ['meilin', M.win, ['ana']],
      ['dmitri', M.win, []],
      ['nok', M.loss, []],
      ['tetsuya', M.win, ['ravi']], // the seventh different opponent; Ravi never played
    ]);
    expect((await rest('stats?select=fighters_beaten', p.token)).body).toEqual([{ fighters_beaten: 7 }]);
  });

  it('never unlocks a fighter twice', async () => {
    const p = await player('rei');
    await steps(p, 'rei', [
      ['ana', M.perfect, ['meilin']],
      ['ana', M.loss, []],
      ['ana', M.perfect, []],
    ]);
    expect(await owned(p)).toEqual(['meilin', 'rei']);
  });
});
