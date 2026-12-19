// Screen flow: Title → Select → Arena → Result, with the rig lab at #lab.
//
// With accounts (a build with a Supabase project): Title offers sign-in and sign-up
// (Login), a new account picks its starter (Starter), and a signed-in player's matches
// run on the server (ServerAuthority) and are saved. Guests play the three starters on
// the local engine, unranked. A signed-in player's account page is at /account, reached
// from the title bar; it has its own address so it can be bookmarked and the browser's
// Back button leaves it. The host must serve index.html for /account.
import { Component, Suspense, lazy, useEffect, useRef, useState, type ReactNode } from 'react';
import { ROSTER, entryById } from './fighters';
import type { RosterEntry } from './fighters/rig';
import { LocalAuthority, type RoundAuthority } from './game/authority';
import { PERSONALITIES, botHandle, createBot, pickBotFighter, tierFor } from './game/bots';
import { createMatch, playExchange, type MatchResult, type MatchState } from './game/engine';
import { freshSeed, seededRng } from './game/rng';
import { STARTER_IDS, type FighterId } from './game/roster';
import type { Exchange } from './game/types';
import { RigLab } from './lab/RigLab';
import { signOut, useAccount } from './lib/auth';
import { PlayCallError, ServerAuthority, resumeRanked, startRanked } from './lib/play';
import { chooseStarter } from './lib/profile';
import { backend } from './lib/supabase';
import { cardSeen, oweCards, unseenCards } from './lib/unseen';
import type { ResumeAnswer } from './server/play';
import { Arena } from './screens/Arena';
import { useCardQueue } from './screens/CardQueue';
import { Login, type LoginMode } from './screens/Login';
import { Result } from './screens/Result';
import { guestLock, playerLock } from './screens/RosterCard';
import { Select } from './screens/Select';
import { Starter } from './screens/Starter';
import { Title, type TitleAccount, type TitleResume } from './screens/Title';
import { Waiting } from './screens/Waiting';
import './screens/screens.css';

export type MatchSetup = Readonly<{
  id: number;
  player: RosterEntry;
  opponent: RosterEntry;
  opponentHandle: string;
  authority: RoundAuthority;
  /** A ranked match picked up part-way, after a reload. */
  resumeFrom?: MatchState;
}>;

/**
 * A fresh unranked match on the local engine: new seed, new bot, so the pattern model
 * starts from nothing. Guests always face the Novice tier. A rematch keeps the opponent.
 * The seed decides the opponent, their handle and every choice the bot makes; tests pass
 * one to replay a match exactly.
 */
export function newMatch(id: number, playerId: string, rematchOf?: MatchSetup, seed: number = freshSeed()): MatchSetup {
  const rng = seededRng(seed);
  const player = entryById(playerId);
  const opponent = rematchOf?.opponent ?? entryById(pickBotFighter(rng, ROSTER.map((e) => e.fighter.id), playerId));
  const opponentHandle = rematchOf?.opponentHandle ?? botHandle(rng);
  const bot = createBot({ tier: tierFor(0), personality: PERSONALITIES[opponent.fighter.personality], rng });
  return Object.freeze({ id, player, opponent, opponentHandle, authority: new LocalAuthority(bot, rng) });
}

/** The engine's state after the throws a resumed match has already played. */
function replay(history: readonly Exchange[]): MatchState {
  return history.reduce((state, e) => playExchange(state, e.player, e.opponent, { playerAuto: e.playerAuto }), createMatch());
}

type Screen =
  | { name: 'title' }
  | { name: 'login'; mode: LoginMode }
  | { name: 'select' }
  | { name: 'starting'; error?: string; unranked?: () => void }
  | { name: 'arena'; match: MatchSetup }
  | { name: 'result'; match: MatchSetup; result: MatchResult; prompt: boolean }
  | { name: 'account' };

const isLab = () => window.location.hash === '#lab';

/** The account page loads when first opened: most visits never go there. */
const Account = lazy(() => import('./screens/Account').then((m) => ({ default: m.Account })));

const HOME_PATH = import.meta.env.BASE_URL;
const ACCOUNT_PATH = `${HOME_PATH}account`;
const atAccount = () => window.location.pathname === ACCOUNT_PATH;
/** Whether this history entry is one the game pushed for the account page. */
const pushedAccount = () => (window.history.state as { rps?: string } | null)?.rps === 'account';

/** A guest is invited to sign up once, after their first win. */
const PROMPTED_KEY = 'rps-throwdown:guest-prompted';
function takeFirstWinPrompt(): boolean {
  try {
    if (window.localStorage.getItem(PROMPTED_KEY)) return false;
    window.localStorage.setItem(PROMPTED_KEY, '1');
    return true;
  } catch {
    return false; // storage blocked: never nag
  }
}

const messageOf = (e: unknown) => (e instanceof Error ? e.message : String(e));

/**
 * The account page's code loads on demand. If that fails (a network drop, or a tab left
 * open across a deploy, whose old chunk is gone), or the page throws, the player gets a
 * message with a way back instead of a blank game (review DEV-3). Try again reloads the
 * page: lazy() keeps the failed import, so only a fresh load can fetch it again.
 */
class AccountBoundary extends Component<{ onBack: () => void; children: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    console.error("Couldn't load the account page:", error);
  }
  render() {
    if (!this.state.failed) return this.props.children;
    return (
      <Waiting
        title="Account"
        message=""
        error="Couldn't load your account page. Check your connection, then try again."
        onRetry={() => window.location.reload()}
        onBack={this.props.onBack}
      />
    );
  }
}

/** The title, with any unlock cards a reload cut short played over it first (review QA-6). */
function TitleScreen(props: Readonly<{ userId: string | null; owned: readonly string[]; account?: TitleAccount; resume?: TitleResume; notice?: string; onPlay: () => void }>) {
  const { userId, owned, ...title } = props;
  const [ids] = useState(() => (userId ? unseenCards(userId, owned) : []));
  const queue = useCardQueue(ids, (id) => userId && cardSeen(userId, id));
  return (
    <>
      <Title {...title} held={queue.holding} />
      {queue.overlay}
    </>
  );
}

export function App() {
  const [screen, setScreen] = useState<Screen>(() => (atAccount() ? { name: 'account' } : { name: 'title' }));
  const [lab, setLab] = useState(isLab);
  const [matches, setMatches] = useState(0);
  const { account, reload } = useAccount();
  const [live, setLive] = useState<ResumeAnswer['live']>(null);
  const [notice, setNotice] = useState('');
  // Bumped to look for a live match again, such as after leaving one the server refused.
  const [resumeCheck, setResumeCheck] = useState(0);
  // The screen as it is now, for the history listener.
  const current = useRef(screen);
  useEffect(() => {
    current.current = screen;
  }, [screen]);

  useEffect(() => {
    const onHash = () => setLab(isLab());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  // The account page has its own address: Back and Forward move on and off it, from the
  // title. Anywhere else, such as mid-match, history can't swap the screen: the address is
  // put back and the screen stays (review DEV-4).
  useEffect(() => {
    const onPop = () => {
      const from = current.current.name;
      if (atAccount()) {
        if (from === 'title' || from === 'account') setScreen({ name: 'account' });
        else window.history.replaceState(null, '', HOME_PATH);
      } else if (from === 'account') setScreen({ name: 'title' });
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);
  // Any other screen lives at the home address.
  useEffect(() => {
    if (screen.name !== 'account' && atAccount()) window.history.replaceState(null, '', HOME_PATH);
  }, [screen.name]);

  const signedIn = account.status === 'signedIn' ? account : null;
  const userId = signedIn?.profile.id ?? null;
  const hasStarter = Boolean(signedIn?.profile.starterId);

  // Once signed in: leave the login screen, and look for a ranked match left mid-way.
  useEffect(() => {
    if (!userId) {
      setLive(null);
      return;
    }
    setScreen((s) => (s.name === 'login' ? { name: 'title' } : s));
    if (!backend || !hasStarter) return;
    let live = true;
    resumeRanked(backend).then(
      (r) => {
        if (!live) return;
        setLive(r.live);
        if (r.expired) {
          setNotice('Your unfinished match timed out and counted as a loss.');
          void reload(); // the loss is on the record now (review DEV-5)
        }
      },
      () => {}, // the title just won't offer a resume
    );
    return () => {
      live = false;
    };
  }, [userId, hasStarter, resumeCheck, reload]);

  // Only a signed-in player has an account page: anyone else goes to the title, which
  // offers sign-in.
  const noAccountPage = screen.name === 'account' && (account.status === 'guest' || account.status === 'off');
  useEffect(() => {
    if (noAccountPage) setScreen({ name: 'title' });
  }, [noAccountPage]);

  if (lab) return <RigLab />;

  const accountsOn = account.status !== 'off';

  const openAccount = () => {
    if (!atAccount()) window.history.pushState({ rps: 'account' }, '', ACCOUNT_PATH);
    setScreen({ name: 'account' });
  };
  /** Leave the account page for the title: back through history if the game put it there. */
  const leaveAccount = () => {
    if (atAccount() && pushedAccount()) window.history.back();
    else setScreen({ name: 'title' });
  };
  const nextId = () => {
    setMatches((n) => n + 1);
    return matches + 1;
  };

  const startUnranked = (playerId: string, rematchOf?: MatchSetup) => {
    setScreen({ name: 'arena', match: newMatch(nextId(), playerId, rematchOf) });
  };

  /** Ask the server for a ranked match. Started from a click, never an effect, so it runs once. */
  const startRankedMatch = (playerId: string, rematch: boolean) => {
    if (!backend) return;
    const api = backend;
    setScreen({ name: 'starting' });
    setLive(null);
    setNotice('');
    startRanked(api, playerId, rematch).then(
      (s) => {
        const match: MatchSetup = Object.freeze({
          id: nextId(),
          player: entryById(s.match.fighter),
          opponent: entryById(s.match.opponent),
          opponentHandle: s.match.handle,
          authority: new ServerAuthority(api, s.match.id, s.next),
        });
        setScreen({ name: 'arena', match });
      },
      (e: unknown) => {
        const message = e instanceof Error ? e.message : String(e);
        // The server is down or unreachable: offer the local engine, unranked (D3).
        const down = e instanceof PlayCallError ? e.status === 0 || e.status >= 500 : true;
        const owned = signedIn?.profile.unlocked ?? [];
        setScreen({ name: 'starting', error: message, unranked: down && owned.includes(playerId as FighterId) ? () => startUnranked(playerId) : undefined });
      },
    );
  };

  const resumeMatch = () => {
    if (!backend || !live) return;
    const match: MatchSetup = Object.freeze({
      id: nextId(),
      player: entryById(live.fighter),
      opponent: entryById(live.opponent),
      opponentHandle: live.handle,
      authority: new ServerAuthority(backend, live.id, live.next, live.history),
      resumeFrom: replay(live.history),
    });
    setLive(null);
    setScreen({ name: 'arena', match });
  };

  const pick = (playerId: string, rematchOf?: MatchSetup) => {
    if (signedIn) startRankedMatch(playerId, rematchOf !== undefined);
    else startUnranked(playerId, rematchOf);
  };

  const finish = (match: MatchSetup, result: MatchResult) => {
    if (match.authority.ranked) void reload(); // new unlocks
    // The cards are owed until closed, so a reload can't lose them (review QA-6).
    const unlocked = match.authority instanceof ServerAuthority ? (match.authority.final()?.unlocked ?? []) : [];
    if (userId && unlocked.length > 0) oweCards(userId, unlocked);
    const prompt = account.status === 'guest' && result.result === 'win' && takeFirstWinPrompt();
    setScreen({ name: 'result', match, result, prompt });
  };

  /** Sign out, to the title. If it fails, the player is still signed in, and told so (review DEV-9). */
  const doSignOut = () => {
    if (!backend) return;
    if (screen.name === 'account') leaveAccount();
    setNotice('');
    signOut(backend).then(
      () => setScreen({ name: 'title' }),
      (e: unknown) => {
        setScreen({ name: 'title' });
        setNotice(messageOf(e));
      },
    );
  };

  // A new account picks its starter before anything else.
  if (signedIn && !hasStarter && screen.name !== 'arena' && screen.name !== 'result') {
    return (
      <Starter
        handle={signedIn.profile.handle}
        onChoose={async (id) => {
          await chooseStarter(backend!, id);
          await reload();
          setScreen({ name: 'select' });
        }}
        onSignOut={() => signOut(backend!)}
      />
    );
  }

  switch (screen.name) {
    case 'title': {
      let bar: TitleAccount | undefined;
      if (account.status === 'loading') bar = { kind: 'loading' };
      else if (account.status === 'guest') bar = { kind: 'guest', onSignIn: () => setScreen({ name: 'login', mode: 'signIn' }), onSignUp: () => setScreen({ name: 'login', mode: 'signUp' }) };
      else if (account.status === 'signedIn') bar = { kind: 'signedIn', handle: account.profile.handle, onAccount: openAccount, onSignOut: doSignOut };
      else if (account.status === 'error') bar = { kind: 'error', message: account.message, onRetry: () => void reload(), onSignOut: doSignOut };
      return (
        <TitleScreen
          key={account.status === 'signedIn' ? account.profile.id : account.status}
          userId={signedIn?.profile.id ?? null}
          owned={signedIn?.profile.unlocked ?? []}
          account={bar}
          resume={live ? { opponentHandle: live.handle, onResume: resumeMatch } : undefined}
          notice={notice || undefined}
          onPlay={() => {
            setNotice('');
            setScreen({ name: 'select' });
          }}
        />
      );
    }
    case 'account':
      if (account.status === 'signedIn' && backend) {
        return (
          <AccountBoundary onBack={leaveAccount}>
            <Suspense fallback={<Waiting title="Account" message="Loading your account." />}>
              <Account
                backend={backend}
                profile={account.profile}
                email={account.session.user.email ?? ''}
                onBack={leaveAccount}
                onPlay={() => setScreen({ name: 'select' })}
                onSignOut={doSignOut}
                onChanged={reload}
                onDeleted={() => {
                  leaveAccount();
                  setNotice('Your account has been deleted.');
                }}
              />
            </Suspense>
          </AccountBoundary>
        );
      }
      if (account.status === 'error') return <Waiting title="Account" message="" error={account.message} onRetry={() => void reload()} onBack={leaveAccount} />;
      return <Waiting title="Account" message="Loading your account." />;
    case 'login':
      return <Login key={screen.mode} backend={backend!} initialMode={screen.mode} onBack={() => setScreen({ name: 'title' })} />;
    case 'select':
      if (account.status === 'loading') return <Waiting title="Select" message="Loading your account." />;
      // Signed in, but the profile didn't load: not a guest, and not able to play ranked.
      if (account.status === 'error') return <Waiting title="Select" message="" error={account.message} onRetry={() => void reload()} onBack={() => setScreen({ name: 'title' })} />;
      return (
        <Select
          available={signedIn ? signedIn.profile.unlocked : accountsOn ? STARTER_IDS : undefined}
          lockFor={signedIn ? (entry) => playerLock(entry, signedIn.profile.stats) : accountsOn ? guestLock : undefined}
          note={signedIn ? `Ranked: your matches count for ${signedIn.profile.handle}.` : accountsOn ? 'Guest: matches are unranked and not saved.' : undefined}
          onSignUp={!signedIn && accountsOn ? () => setScreen({ name: 'login', mode: 'signUp' }) : undefined}
          onPick={(id) => pick(id)}
          onBack={() => setScreen({ name: 'title' })}
        />
      );
    case 'starting':
      return (
        <Waiting
          title="Get ready"
          message="Finding you an opponent."
          error={screen.error}
          onBack={() => setScreen({ name: 'select' })}
          onUnranked={screen.unranked}
        />
      );
    case 'arena': {
      const { match } = screen;
      return (
        <Arena
          key={match.id}
          player={match.player}
          opponent={match.opponent}
          opponentHandle={match.opponentHandle}
          authority={match.authority}
          resumeFrom={match.resumeFrom}
          modeLabel={match.authority.ranked ? 'Ranked' : accountsOn ? 'Unranked' : undefined}
          onFinish={(result) => finish(match, result)}
          onLeave={() => {
            void reload();
            setResumeCheck((n) => n + 1);
            setScreen({ name: 'title' });
          }}
        />
      );
    }
    case 'result': {
      const { match, result } = screen;
      const final = match.authority instanceof ServerAuthority ? match.authority.final() : null;
      return (
        <Result
          key={match.id}
          result={result}
          player={match.player}
          opponent={match.opponent}
          opponentHandle={match.opponentHandle}
          saveNote={match.authority.ranked ? 'Saved to your account.' : accountsOn ? 'Unranked: not saved.' : undefined}
          unlocked={final?.unlocked}
          onCardSeen={(id) => userId && cardSeen(userId, id)}
          signUpPrompt={
            screen.prompt
              ? { onSignUp: () => setScreen({ name: 'login', mode: 'signUp' }), onDismiss: () => setScreen({ ...screen, prompt: false }) }
              : undefined
          }
          onRematch={() => (match.authority.ranked ? startRankedMatch(match.player.fighter.id, true) : startUnranked(match.player.fighter.id, match))}
          onSelect={() => setScreen({ name: 'select' })}
          onTitle={() => setScreen({ name: 'title' })}
        />
      );
    }
  }
}
