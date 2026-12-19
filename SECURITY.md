# Security policy

## Supported versions

The `main` branch. The game has no releases yet; the first one comes with milestone 9
(polish and ship). Fixes land on `main`.

## Reporting a vulnerability

Please don't put details of a vulnerability in a public issue, pull request or discussion.

- If this repository's **Security** tab offers **Report a vulnerability**, use it. The
  report stays private between you and the maintainer.
- If it doesn't, open an issue titled "Security: private contact needed", with no details
  in it, and the maintainer will reply with a private way to send them.

Please include what an attacker could do, the steps or requests that show it, and the
commit you tested. You'll get a reply on the report. Once a fix is merged, the report can
be published, with credit if you'd like it.

## What counts

Anything that lets one player read or change another player's data, play or record a
match they didn't play, unlock a fighter without meeting its condition, take over or
delete an account, or get a secret key. The game's own rules for this are in
[SPEC.md](SPEC.md) and the [README](README.md):

- Only the anon or publishable Supabase key ships to the browser. Row-level security does
  the rest, and the build fails if a secret key reaches it.
- The server decides every ranked round. The browser can't write a match, an unlock or a stat.

The local Supabase stack's keys are the same on every machine and are not secrets. A
report about them isn't a vulnerability unless a hosted project uses them.

## For contributors

Run `npm run hooks` once per clone, so a secret scan runs before every commit, and see
[CONTRIBUTING.md](CONTRIBUTING.md). CI scans the whole history on every pull request.
