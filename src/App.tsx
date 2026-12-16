// Screen flow: Title → Select → Arena → Result, with the rig lab at #lab.
// Login and Account arrive with Supabase in milestone 7.
import { useEffect, useState } from 'react';
import { ROSTER, entryById } from './fighters';
import type { RosterEntry } from './fighters/rig';
import { PERSONALITIES, botHandle, createBot, pickBotFighter, tierFor, type BotOpponent } from './game/bots';
import type { MatchResult } from './game/engine';
import { freshSeed, seededRng } from './game/rng';
import type { Rng } from './game/types';
import { RigLab } from './lab/RigLab';
import { Arena } from './screens/Arena';
import { Result } from './screens/Result';
import { Select } from './screens/Select';
import { Title } from './screens/Title';
import './screens/screens.css';

export type MatchSetup = Readonly<{
  id: number;
  player: RosterEntry;
  opponent: RosterEntry;
  opponentHandle: string;
  bot: BotOpponent;
  rng: Rng;
}>;

/**
 * A fresh match: new seed, new bot, so the pattern model starts from nothing. The bot is
 * Novice until accounts track matches played (milestone 7). A rematch keeps the opponent.
 * The seed decides the opponent, their handle and every choice the bot makes; tests pass
 * one to replay a match exactly.
 */
export function newMatch(id: number, playerId: string, rematchOf?: MatchSetup, seed: number = freshSeed()): MatchSetup {
  const rng = seededRng(seed);
  const player = entryById(playerId);
  const opponent = rematchOf?.opponent ?? entryById(pickBotFighter(rng, ROSTER.map((e) => e.fighter.id), playerId));
  const opponentHandle = rematchOf?.opponentHandle ?? botHandle(rng);
  const bot = createBot({ tier: tierFor(0), personality: PERSONALITIES[opponent.fighter.personality], rng });
  return Object.freeze({ id, player, opponent, opponentHandle, bot, rng });
}

type Screen =
  | { name: 'title' }
  | { name: 'select' }
  | { name: 'arena'; match: MatchSetup }
  | { name: 'result'; match: MatchSetup; result: MatchResult };

const isLab = () => window.location.hash === '#lab';

export function App() {
  const [screen, setScreen] = useState<Screen>({ name: 'title' });
  const [lab, setLab] = useState(isLab);
  const [matches, setMatches] = useState(0);

  useEffect(() => {
    const onHash = () => setLab(isLab());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  if (lab) return <RigLab />;

  const start = (playerId: string, rematchOf?: MatchSetup) => {
    setMatches((n) => n + 1);
    setScreen({ name: 'arena', match: newMatch(matches + 1, playerId, rematchOf) });
  };

  switch (screen.name) {
    case 'title':
      return <Title onPlay={() => setScreen({ name: 'select' })} />;
    case 'select':
      return <Select onPick={(id) => start(id)} onBack={() => setScreen({ name: 'title' })} />;
    case 'arena': {
      const { match } = screen;
      return (
        <Arena
          key={match.id}
          player={match.player}
          opponent={match.opponent}
          opponentHandle={match.opponentHandle}
          bot={match.bot}
          rng={match.rng}
          onFinish={(result) => setScreen({ name: 'result', match, result })}
        />
      );
    }
    case 'result': {
      const { match, result } = screen;
      return (
        <Result
          result={result}
          player={match.player}
          opponent={match.opponent}
          opponentHandle={match.opponentHandle}
          onRematch={() => start(match.player.fighter.id, match)}
          onSelect={() => setScreen({ name: 'select' })}
          onTitle={() => setScreen({ name: 'title' })}
        />
      );
    }
  }
}
