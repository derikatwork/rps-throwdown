# Contributing

Thanks for helping. [SPEC.md](SPEC.md) is the source of truth for what the game is, and
the [README](README.md) explains how it's built and run. This file covers how a change
gets in. Everyone taking part follows the [Code of Conduct](CODE_OF_CONDUCT.md). To report
a vulnerability, see [SECURITY.md](SECURITY.md), not an issue.

## Set up

Follow [Running it](README.md#running-it) in the README: Node 22.18 or newer, `npm install`,
and for accounts, Docker with the local Supabase stack (`npx supabase start`). Then turn
on the pre-commit secret scan, once per clone:

```bash
npm run hooks
```

## Before you open a pull request

Run what CI runs. Each one must pass:

```bash
npm run typecheck
```

```bash
npm test
```

```bash
npm run build
```

```bash
npm run test:db
```

```bash
npm run e2e:ci
```

```bash
npm run secrets
```

`npm run test:db` and `npm run e2e:ci` need the local stack running. `npm run e2e:ci` is
the script CI runs: the tests run on your machine and the browser in Playwright's Docker
image, so a pass here is a pass in CI. (`npm run e2e` uses a browser installed on your
machine instead, which is quicker while you work but not what CI runs.)

Then:

- **Tests.** New behaviour comes with tests, including the unhappy paths. Every bug fix
  comes with a test that fails without the fix. Never skip, disable or loosen a test to get
  a green run; a flaky test is a bug to fix.
- **Changelog.** Add a line under `Unreleased` in [CHANGELOG.md](CHANGELOG.md) for anything a
  player, a contributor or someone hosting the game would notice.
- **Docs.** Update the README when behaviour, set-up or a command changes.
- **Pull request.** Fill in the template. One change per pull request, small enough to
  review in one sitting.

## Commits

Use [Conventional Commits](https://www.conventionalcommits.org/en/v1.0.0/):
`type(scope): summary`, in the imperative, under about 72 characters. Types: `feat`, `fix`,
`docs`, `test`, `refactor`, `perf`, `build`, `ci` and `chore`. Scopes are the area touched,
such as `account`, `db`, `arena`, `fighters`, `ci` or `e2e`.

```text
fix(db): lock the profile before the match in play_throw
```

## Database changes

- Add a new file to `supabase/migrations`. Never edit a migration that has reached `main`:
  hosted projects have already run it.
- Write its rollback in `supabase/rollbacks`, with the same name, and run both ways on a
  scratch database before you open the pull request: forward, back, then forward again.
- Keep checks in the database (constraints, row-level security, `security definer`
  functions with a fixed `search_path`), not only in the browser.
- Add database tests in `db/` for what the change allows and what it refuses.

## Art and assets

The game's art is SVG and CSS written in this repository: no emoji, no raster images, no
icon fonts, no third-party sprite packs or copied character designs (SPEC.md, "Hard
rules"). After changing a fighter, the rig or a stage, run `npm run pixelate` and commit
`src/pixel/data`. Record any new asset, with its source and licence, in
[ASSETS.md](ASSETS.md).

## Secrets

Never commit `.env.local` or any secret or service-role key. Only the anon or publishable
key goes into the build. `.env.e2e` holds the local stack's publishable key, which is the
same on every machine and isn't a secret. The pre-commit hook and CI run gitleaks with
[.gitleaks.toml](.gitleaks.toml).

## Review records

`.shop/` holds the project's review records: each work item's reports and pull request
evidence (`.shop/work/`), the quality ledger (`.shop/ledger.csv`) and the backlog
(`.shop/backlog.md`). Security findings stay in `.shop/private/` until they are fixed, and
that folder is never committed.
