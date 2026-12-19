<!-- Title: a Conventional Commit, e.g. "fix(db): lock the profile before the match". -->

## What changed and why

## How it was tested

<!-- Commands you ran and their results. Name the tests that cover each change. -->

- [ ] `npm run typecheck`
- [ ] `npm test`
- [ ] `npm run build`
- [ ] `npm run test:db` (local stack)
- [ ] `npm run e2e:ci` (local stack and Docker)
- [ ] `npm run secrets`

## Database

<!-- New migrations and their rollbacks in supabase/rollbacks, run forward, back and forward again. Or "none". -->

## Screenshots or UI notes

<!-- Or "none". -->

## Checklist

- [ ] Every bug fix has a test that fails without it
- [ ] `CHANGELOG.md` has a line under Unreleased, or nothing here is user-facing
- [ ] README updated if behaviour, set-up or a command changed
- [ ] New assets recorded in `ASSETS.md`, with source and licence
- [ ] No secrets, keys or personal data in the diff
- [ ] Security problems are described in counts only; details stay private until fixed (SECURITY.md)
