// The service-role key helper the database tests, the end-to-end tests and the screenshot
// script share (db/support.ts). When the Supabase CLI can't answer, the error must carry
// the CLI's own reason: CI once showed only "Command failed" (review RA-2).
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const execFileSync = vi.fn();
vi.mock('node:child_process', () => ({ execFileSync }));

async function load() {
  vi.resetModules();
  return import('../db/support.ts');
}

describe('serviceKey', () => {
  const saved = process.env.SUPABASE_SERVICE_ROLE_KEY;
  beforeEach(() => {
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    execFileSync.mockReset();
  });
  afterEach(() => {
    if (saved === undefined) delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    else process.env.SUPABASE_SERVICE_ROLE_KEY = saved;
  });

  it("puts the CLI's own reason in the error, with what to do about it (RA-2)", async () => {
    execFileSync.mockImplementation(() => {
      throw Object.assign(new Error('Command failed: npx supabase status -o env'), {
        stderr: 'failed to inspect container health: docker: command not found\n',
      });
    });
    const { serviceKey } = await load();
    expect(() => serviceKey()).toThrow(/docker: command not found\. Set SUPABASE_SERVICE_ROLE_KEY, or run where Docker can see the stack\./);
    // stderr is piped, so there is a reason to read.
    expect(execFileSync.mock.calls[0]?.[2]).toMatchObject({ stdio: ['ignore', 'pipe', 'pipe'] });
  });

  it('falls back to the error message when the CLI printed nothing', async () => {
    execFileSync.mockImplementation(() => {
      throw new Error('spawn npx ENOENT');
    });
    const { serviceKey } = await load();
    expect(() => serviceKey()).toThrow(/spawn npx ENOENT/);
  });

  it('says the stack may be down when the CLI answers without a key', async () => {
    execFileSync.mockReturnValue('API_URL="http://127.0.0.1:54321"\n');
    const { serviceKey } = await load();
    expect(() => serviceKey()).toThrow(/gave no SERVICE_ROLE_KEY\. Is the local stack running/);
  });

  it('reads the key from the CLI, and prefers the environment without asking it', async () => {
    execFileSync.mockReturnValue('SERVICE_ROLE_KEY="local-test-key"\n');
    expect((await load()).serviceKey()).toBe('local-test-key');
    process.env.SUPABASE_SERVICE_ROLE_KEY = 'from-env';
    execFileSync.mockReset();
    expect((await load()).serviceKey()).toBe('from-env');
    expect(execFileSync).not.toHaveBeenCalled();
  });
});
