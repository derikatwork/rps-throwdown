// Before the database tests: the stack must be up and take .env.e2e's key.
import { STACK, STACK_DOWN_REASON, stackUp } from '../e2e/stack.ts';

export default async function setup(): Promise<void> {
  if (!(await stackUp())) throw new Error(`${STACK_DOWN_REASON} (looked for it at ${STACK.url})`);
}
