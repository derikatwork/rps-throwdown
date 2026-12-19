// What a player reads when a request fails (review DEV-8, UX-7, QA-4): what didn't happen,
// and what to do about it. The raw detail ("TypeError: Failed to fetch", a server code)
// goes to the console for whoever is debugging, never onto the screen.

/** The form field a failure is about, so the page can mark it and move focus to it (review UX-9). */
export type Field = 'email' | 'password' | 'current' | 'handle' | 'code' | 'confirm';

/** A failure worth showing the player, in a sentence they can act on. */
export class AccountError extends Error {
  readonly field?: Field;
  constructor(message: string, field?: Field) {
    super(message);
    this.field = field;
  }
}

export const CHECK_CONNECTION = 'Check your connection, then try again.';
export const OUR_SIDE = 'Something went wrong on our side: try again in a moment.';

const messageOf = (e: unknown): string => {
  if (typeof e === 'string') return e;
  if (e && typeof e === 'object' && 'message' in e) return String((e as { message: unknown }).message);
  return '';
};

/** Whether a request never got an answer: offline, blocked, or the server unreachable. */
export function isNetworkFailure(e: unknown): boolean {
  // Chrome, Firefox, Safari and Node word it differently.
  return e instanceof TypeError || /failed to fetch|networkerror|network request failed|load failed|fetch failed/i.test(messageOf(e));
}

/** "<what didn't happen>. <what to do>", with the detail logged. */
export function requestFailed(what: string, detail: unknown): AccountError {
  console.error(`${what}:`, detail);
  return new AccountError(`${what}. ${isNetworkFailure(detail) ? CHECK_CONNECTION : OUR_SIDE}`);
}
