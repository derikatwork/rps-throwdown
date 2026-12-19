# Front-End Designer report: PR 9 (milestone 8), round 1, 2026-12-19

**Build:** 7427744 · **What I checked:** the running build (`npm run build -- --mode e2e`, `vite preview` on port 4302, local Supabase stack). I covered three surfaces. (1) Fighter select, for a guest, a fresh account and a mid-progress account. (2) The NEW CHALLENGER card, in the rig lab and in a real ranked 3–0 that unlocked three fighters. (3) `/account` in every state, with every form message, reachability from the title bar and the Back controls. Each was checked at 360×740, 844×390, 768×1024 and 1280×800, plus 640×400 (200 % zoom) and 320 px reflow.
**Tools run:**
- build (tsc + vite, e2e mode): passed.
- Playwright Chromium scripts: all re-run this round. Scripts are in `/tmp/claude-0/s/754126305224/scratchpad/agents/design/` and screenshots in `…/design/shots/`.
- axe-core 4.14.1: 0 violations on the account page (phone and desktop), guest and ranked select, and the card mid-sequence and finished. Banner and name contrast came back "incomplete" (text shadows), so I computed them by hand.
- Contrast: computed from `src/styles/tokens.css` (`contrast.py`).
- Screen reader: not run (none installed). The manual equivalent was Playwright ARIA snapshots, accessible names and roles, and `role=alert`/`status` checks.
- Lighthouse: not run (not installed; it is the milestone 9 gate).
- `npm test`: not run (QA's remit).

**Summary:** defects: Critical 0 · High 0 · Medium 1 · Low 14; pre-existing 1; enhancements 3

## Findings

### UX-1: [Account forms] Keyboard focus is dropped to the page after Save handle, Change password, Delete account and Try again
- **Type:** defect
- **Severity:** Medium
- **Route to:** Developer
- **Stage of origin:** 2 Build
- **Where:** `src/screens/Account.tsx:289`, `:355`, `:413` (submit buttons use `disabled={busy || …}`); `:110` (Try again is removed when the error clears)
- **Heuristic or guideline:** WCAG 2.4.3 Focus Order, 2.4.7 Focus Visible; Nielsen 1 (visibility of system status)
- **What the user experiences:** A keyboard user presses a form's button. When the server answers, no element has focus and no focus ring shows anywhere. A screen reader falls back to the document. Every server-checked submit on the page does this.
- **Steps or proof:** 1280×800, signed in, open Account.
  - Type `xxshitxx` in New handle, Tab to Save handle, press Enter.
  - Fill the password form with a wrong current password, Tab to Change password, press Enter.
  - `focusloss.cjs`.
- **Expected:** Focus stays on a visible control or moves to the message, such as the invalid field.
- **Actual:**
  ```
  handle: focus before Enter BUTTON:Save handle
  handle: after server error, focus BODY | alert: That handle isn't allowed. Try another.
  password: focus before Enter BUTTON:Change password
  password: after server error, focus BODY
  password: next Tab lands on BUTTON:Sign out
  ```
  - `forms3.cjs` also shows `"focus":"BODY…"` after each of these: "Enter your current password.", "That isn't your current password.", "That's your password already. Choose a new one.", "Password changed." and the delete form's "That isn't your password.".
  - `states.cjs`: after Try again recovers, `RECOVERED after 95 ms; focus on BODY`.
  - Client-side errors (mismatch, too short) keep focus on the button, because no busy render happens.
  - Chrome's navigation starting point means the next Tab still moves on sensibly, but nothing is focused or visible in between.
- **Evidence:** `shots/focusloss-password-desktop.png` (after the error there is no focus ring anywhere on screen)
- **Recommended change:**
  - Keep the submit buttons focusable while busy: `aria-disabled="true"`, ignore clicks, show the "Saving…" label. Don't set `disabled` on a focused button.
  - Or, when the answer arrives, move focus to the invalid field (on error) or to the status line (on success, `tabIndex={-1}`).
  - For Try again, keep the button mounted with a busy label until the load ends, then focus the Fighter records heading.
  - Add a test that `document.activeElement` is not `body` after each submit.

### UX-2: [NEW CHALLENGER] Banner text is 4.42:1 on phones, below AA for its size
- **Type:** defect
- **Severity:** Low
- **Route to:** Designer (colour), then Developer
- **Stage of origin:** 1 Design
- **Where:** `src/screens/screens.css:358` `.challenger-banner`: `color: var(--signal)` on `background: var(--danger-shade)`, `font-size: clamp(14px, 6.2cqw, 34px)`
- **Heuristic or guideline:** WCAG 1.4.3 Contrast (Minimum)
- **What the user experiences:** The card's headline is amber on dark red. On a phone it is just under the contrast floor for its size.
- **Steps or proof:**
  - `#ffc93c` on `#b3163a` = **4.42:1** (`contrast.py`).
  - Rendered banner (`banner.cjs`):
    ```
    phone   {"size":"17.856px","weight":"700",…}
    land    {"size":"24.6324px",…}
    tablet  {"size":"31.992px",…}
    desktop {"size":"31.744px",…}
    ```
  - 17.9 px bold is under 18.66 px, so it counts as normal text and needs 4.5:1. It fails on the 360 px phone. It passes as large text at 844 px and up.
  - axe reports "incomplete: complex text shadows".
- **Expected:** at least 4.5:1 at every size.
- **Actual:** 4.42:1 at phone size.
- **Evidence:** `shots/card-ana-phone-done.png`, `banner.cjs` output above
- **Recommended change:** Use the existing `--signal-light` (`#ffe680`) on `--danger-shade`, which gives 5.46:1 with no new token. Or darken the band to `#9e1233`, which gives 5.28:1 with the amber kept.

### UX-3: [NEW CHALLENGER] The banner and the fighter's name render in synthesized bold, smearing the pixel font
- **Type:** defect
- **Severity:** Low
- **Route to:** Developer
- **Stage of origin:** 2 Build
- **Where:** `screens.css:358` (`.challenger-banner`, an `h2`) and `:385` (`.challenger-name`, a `<b>`). Neither sets `font-weight: 400`. `src/main.tsx:4` loads only `press-start-2p/latin-400.css`.
- **Heuristic or guideline:** the game's 16-bit visual language; Nielsen 4 (consistency). Every other heading and name in the game (section titles, fighter cards, title bar, `.field-literal`) sets 400.
- **What the user experiences:** The two largest words on the reward card look blurred and heavy next to crisp pixel type everywhere else.
- **Steps or proof:** `weights.cjs` gives `SPAN: 700 31.744px` and `challenger-name: 700 28px`. `banner.cjs` gives `"synth":"weight style small-caps"`.
- **Expected:** weight 400, as on every other surface.
- **Actual:** weight 700, synthesized by the browser.
- **Evidence:** `shots/card-weight-compare.png` (top: as built; bottom: the same card with `font-weight: 400`)
- **Recommended change:** `font-weight: 400` on `.challenger-banner` and `.challenger-name`.

### UX-4: [NEW CHALLENGER] A horizontal scrollbar flashes as each card opens, and the stage is drawn outside the card
- **Type:** defect
- **Severity:** Low
- **Route to:** Developer (Designer decides whether the slide is clipped to the frame)
- **Stage of origin:** 2 Build
- **Where:** `screens.css:320-325` (`.challenger { overflow-y: auto }`, so `overflow-x` computes to `auto`) with `@keyframes challenger-slide { from { translate: 110% 0 } }`
- **Heuristic or guideline:** Nielsen 8 (aesthetic, minimal design); 16-bit visual language
- **What the user experiences:** For about 480 ms on every card, a scrollbar appears along the bottom of the screen and the stage hangs off the card's right edge across the backdrop. With several unlocks this repeats per card.
- **Steps or proof:** Desktop, rig lab, New challenger → Ana. `slidebar.cjs` runs with real scrollbars (Playwright hides them by default):
  ```
  during slide {"phase":"stage","sw":1369,"cw":1265,"barH":15} | after {"phase":"pose","sw":1265,"cw":1265,"barH":0}
  ```
  `misc.cjs`, with hidden scrollbars, gives `{"sw":1377,"cw":1280,…,"ox":"auto"}`.
- **Expected:** no scrollbar, and the stage stays inside the frame or the screen.
- **Actual:** a 15 px horizontal scrollbar during the slide.
- **Evidence:** `shots/card-ana-desktop-slide-150ms-scrollbars.png`
- **Recommended change:** `overflow: hidden auto` on `.challenger`. If the stage should wipe in inside the frame, as the result screen's frames suggest, also set `overflow: clip` on `.challenger-card`.

### UX-5: [NEW CHALLENGER] During the sequence, Tab does nothing, while Shift, Ctrl, Alt and F5 skip it and are swallowed
- **Type:** defect
- **Severity:** Low
- **Route to:** Developer
- **Stage of origin:** 2 Build
- **Where:** `src/screens/NewChallenger.tsx:79-95` (any non-Tab key calls `preventDefault()` and `finish()`; Tab calls `preventDefault()` and nothing else)
- **Heuristic or guideline:** Nielsen 4 (consistency: the finisher's skip, `src/fx/finishers.tsx:264-266`, ignores modifier keys); Nielsen 3 (user control)
- **What the user experiences:**
  - A keyboard user who presses Tab to reach the visible Continue button gets nothing for up to 3.7 s.
  - Pressing a lone modifier, which screen-reader users do often, skips the animation.
  - Browser keys such as F5 (reload) are blocked while the card plays.
- **Steps or proof:** `lab-keys.cjs`, desktop, Ravi:
  ```
  Shift: phase stage -> done, defaultPrevented=true
  Control: phase stage -> done, defaultPrevented=true
  Alt: phase stage -> done, defaultPrevented=true
  Tab: phase stage -> stage, defaultPrevented=true, focus=challenger
  F5: phase stage -> done, defaultPrevented=true
  ```
- **Expected:**
  - Tab finishes the card and focuses Continue.
  - Lone modifiers and keys combined with Ctrl, Meta or Alt are ignored, as the finisher does.
  - Keys the card doesn't act on are not prevented.
- **Actual:** as above.
- **Evidence:** `lab-keys.cjs` output above
- **Recommended change:**
  - Reuse the finisher's `MODIFIERS` and modifier-key guard.
  - Treat Tab as "finish, then focus Continue".
  - Only call `preventDefault()` for keys the card consumes.

### UX-6: [Account header] A long handle breaks mid-word in the page heading, at every target size
- **Type:** defect
- **Severity:** Low
- **Route to:** Developer
- **Stage of origin:** 2 Build
- **Where:** `screens.css:432` `.account-handle { font-size: clamp(16px, 6.4vw, 32px); overflow-wrap: anywhere }` inside the two-column header (`:427`). The code comment says it "shrinks to fit a phone rather than run off it".
- **Heuristic or guideline:** Nielsen 8; 16-bit visual language; the code's own stated intent
- **What the user experiences:** The heading, which is the player's identity, splits as "UxLongName / _28998" or "UxTwelve_669882 / 8".
- **Steps or proof:** `longhandle.cjs` with a 16-character handle `UxLongName_28998`:
  ```
  phone   {"font":"23.04px","lines":2,"w":332}
  land    {"font":"32px","lines":2,"w":363}
  tablet  {"font":"32px","lines":2,"w":328}
  desktop {"font":"32px","lines":2,"w":501}
  ```
  The font is monospace with a 1 em advance, so handles longer than these break: phone 14 characters, 844 landscape 11, **768 tablet 10**, desktop 15.
- **Expected:** a handle of up to 16 characters fits on one line.
- **Actual:** mid-word breaks on all four viewports. Only 640×400 fits on one line.
- **Evidence:**
  - `shots/long-account-tablet.png`
  - `shots/twelve-account-desktop.png` (top left)
  - `shots/crop-twelve-phone-top.png`
  - `shots/crop-twelve-land-top.png`
- **Recommended change:** Size the heading from its column, not the viewport: `container-type: inline-size` on `.account-id` and `font-size: min(32px, 100cqi / 16)` (16 is the maximum handle length). Keep `overflow-wrap` only as a last resort.

### UX-7: [Account] Error states show technical text: "TypeError: Failed to fetch", "internal error"
- **Type:** defect
- **Severity:** Low
- **Route to:** Developer
- **Stage of origin:** 2 Build
- **Where:**
  - `src/lib/account.ts:72-73`
  - `src/lib/profile.ts:33` (the new stats read)
  - shown at `Account.tsx:105-114` and `App.tsx:289`
- **Heuristic or guideline:** Nielsen 9 (plain-language error messages); role card: "Every error has a screen"
- **What the user experiences:** The sentence starts well, then ends in developer text. It doesn't say whether to wait, check the connection or try again.
- **Steps or proof:**
  - `states.cjs`, fighter_records request aborted: `Couldn't load your fighters' records: TypeError: Failed to fetch`.
  - Matches request answering 500: `Couldn't load your matches: internal error`.
  - `profile-error.cjs`, stats request answering 500 at `/account`: `ACCOUNT | Couldn't load your record: internal error | BACK`.
  - `offline-profile.cjs`, stats request aborted, at 15 s: `Couldn't load your record: TypeError: Failed to fetch`.
- **Expected:** a player sentence, for example "Couldn't reach the server. Check your connection, then try again."
- **Actual:** raw `error.message` appended.
- **Evidence:** `shots/mid-account-error-box-phone.png`, `shots/offline-profile-account-phone.png`
- **Recommended change:**
  - Map network failures (`Failed to fetch`) to "Couldn't reach the server. Check your connection, then try again."
  - Map anything else to "Something went wrong on our side. Try again in a moment."
  - Log the raw message to the console.

### UX-8: [Account] When the profile can't load at `/account`, the page offers only Back, not Try again
- **Type:** defect
- **Severity:** Low
- **Route to:** Developer
- **Stage of origin:** 2 Build
- **Where:** `src/App.tsx:289` `<Waiting title="Account" message="" error={account.message} onBack={leaveAccount} />`
- **Heuristic or guideline:** Nielsen 3 (user control), Nielsen 9 (help users recover)
- **What the user experiences:** Reloading or bookmarking `/account` during a server hiccup leaves an error with one way out. Recovery takes three steps: Back, then Try again on the title bar, then Account.
- **Steps or proof:** `profile-error.cjs`:
  ```
  10000ms … ACCOUNT | Couldn't load your record: internal error | BACK
  after Back: … Couldn't load your record: internal error | TRY AGAIN | SIGN OUT …
  ```
- **Expected:** Try again on the account screen, as the title bar offers.
- **Actual:** Back only.
- **Evidence:** `shots/mid-account-profile-error-phone.png`
- **Recommended change:** Give `Waiting` a retry action that calls `reload()` (the title bar's `onRetry`), labelled "Try again" as on the title.

### UX-9: [Delete account and password forms] A disabled Delete button gives no reason, and only the handle field is ever marked invalid
- **Type:** defect
- **Severity:** Low
- **Route to:** Developer
- **Stage of origin:** 2 Build
- **Where:**
  - `Account.tsx:370`, `:413`: the button is disabled until the typed text equals the handle exactly and a password is entered.
  - `src/lib/account.ts:181`, `:189`: "Enter your password." and "Type your handle exactly as it appears to confirm." can never show.
  - `Account.tsx:321-353` and `:384-411`: no `aria-invalid` and no `aria-describedby` pointing to the error.
- **Heuristic or guideline:** Nielsen 1 and 9; WCAG 3.3.1 Error Identification (consistency of marking)
- **What the user experiences:**
  - Someone types their handle in lower case or with a trailing space, and the red button stays dimmed with no explanation.
  - After "That isn't your current password." no field turns red, though the handle field does for its own errors.
- **Steps or proof:** `forms3.cjs`, phone:
  ```
  DELETE handle wrong case -> {"error":"","status":"","btn":"Delete account [disabled]","invalid":[]}
  DELETE handle trailing space -> {"error":"","status":"","btn":"Delete account [disabled]","invalid":[]}
  DELETE no password -> {"error":"","status":"","btn":"Delete account [disabled]","invalid":[]}
  PASSWORD wrong current -> {"error":"That isn't your current password.",…,"invalid":[]}
  HANDLE word list "xxshitxx" -> {"error":"That handle isn't allowed. Try another.",…,"invalid":["handle"]}
  ```
- **Expected:**
  - A visible reason when the confirmation doesn't match, such as "Capitals must match: type UxRenamed_6989".
  - Fields marked the same way on all three forms.
- **Actual:** a silent disabled button, and inconsistent marking.
- **Evidence:** `shots/form-delete-wrongcase-phone.png`, `shots/focusloss-password-desktop.png` (the handle field is red; the password fields are not)
- **Recommended change:**
  - Show a hint under the confirm field once the text matches the handle except for case or spaces.
  - Or keep the button enabled and show the existing server-style sentence on submit.
  - On every form, set `aria-invalid` and `aria-describedby` to the error on the field at fault.

### UX-10: [Account] The page scrolls sideways at 320 CSS px (WCAG 1.4.10 Reflow)
- **Type:** defect
- **Severity:** Low
- **Route to:** Developer
- **Stage of origin:** 2 Build
- **Where:** `screens.css:218` `.field input` has no `min-width: 0`. The text input's intrinsic width (274 px) makes each account form 310 px wide in a 292 px column.
- **Heuristic or guideline:** WCAG 1.4.10 Reflow
- **What the user experiences:** At 400 % zoom on a 1280 px screen, or on a 320 px phone, the account settings run 4 px past the screen, so the page pans sideways.
- **Steps or proof:**
  - `reflow.cjs` at 320×256: `ACCOUNT 320: {"sw":324,"cw":320,"els":["DIV.account-section-head right=324","DIV.account-controls right=324","FORM.account-form px-frame right=324",…]}`. Select and title at 320 show no overflow.
  - `reflow2.cjs`: as built `{"sw":324,…,"input":274,"form":310}`; with `.field input { min-width: 0 }`, `{"sw":320,…,"form":292}`.
- **Expected:** `scrollWidth == clientWidth` at 320.
- **Actual:** 324 vs 320.
- **Evidence:** `shots/reflow320-account-settings.png`
- **Recommended change:** `.field input { min-width: 0; width: 100%; }`. It's a shared class; the login form benefits too.

### UX-11: [Account] `/account` keeps the generic page title, and arriving announces only the handle
- **Type:** defect
- **Severity:** Low
- **Route to:** Developer
- **Stage of origin:** 2 Build
- **Where:** `index.html:7` (the title is never changed); `Account.tsx:66` (focus goes to an `h1` that holds only the handle)
- **Heuristic or guideline:** WCAG 2.4.2 Page Titled (the page has its own address, bookmark and history entry); Nielsen 1
- **What the user experiences:** The tab, bookmark and history all read "Rock Paper Scissors Throwdown". A screen-reader user arriving hears "UxMid_62269929, heading level 1" with no word "account".
- **Steps or proof:** `misc.cjs`: `title on /account: "Rock Paper Scissors Throwdown" http://127.0.0.1:4302/account`. `states.cjs`: `DIRECT ok … focus H1 UxMid_62269929`.
- **Expected:** a distinct title, and an announced purpose.
- **Actual:** the same title as the home page; the heading announces only the handle.
- **Evidence:** script output above
- **Recommended change:**
  - Set `document.title = 'Account · Rock Paper Scissors Throwdown'` while on `/account`, and restore it on leave.
  - Add "Your account" to the heading's accessible name, for example by moving the eyebrow inside the `h1` as a visually separate line.

### UX-12: [Change handle] The 16-character limit counts the spaces that are then trimmed, so a pasted handle is saved shortened
- **Type:** defect
- **Severity:** Low
- **Route to:** Developer
- **Stage of origin:** 2 Build
- **Where:** `Account.tsx:278` (`maxLength={16}`) with `:258` (`value.trim()`)
- **Heuristic or guideline:** Nielsen 5 (error prevention)
- **What the user experiences:** Pasting "␣␣UxRenamed_69898288␣␣" quietly saves "UxRenamed_6989". A 17th typed character is dropped without a word.
- **Steps or proof:** `forms3.cjs`:
  ```
  HANDLE ok with spaces "  UxRenamed_69898288  " -> {"status":"Your handle is now UxRenamed_6989.",…} | field="  UxRenamed_6989"
  HANDLE typed 17 chars -> field "UxSeventeenChars"
  ```
- **Expected:** Spaces are trimmed before the length is counted. Over-long input gets the existing message: "Handles are 3 to 16 letters, digits or underscores."
- **Actual:** truncated silently. The success line does show the result.
- **Evidence:** `shots/form-handle-success-phone.png`
- **Recommended change:** Drop `maxLength` and let the existing format check report the length. Or trim on input.

### UX-13: [Design tokens] The danger button's colours are hard-coded outside `tokens.css`
- **Type:** defect
- **Severity:** Low
- **Route to:** Developer
- **Stage of origin:** 2 Build
- **Where:** the `screens.css` `.btn--danger` block: `#ff8197` (×2), `#ff5c77`, `#ff9aac`
- **Heuristic or guideline:** role card, design tokens: "a small system the whole build uses … implemented as CSS variables"
- **What the user experiences:** nothing today. These are the only raw hex values the PR adds to the stylesheet, and the next red button will drift.
- **Steps or proof:** `git diff e5af920...7427744 -- src/screens/screens.css | grep -nE "^\+.*#[0-9a-fA-F]{3,6}"` lists four lines, all in `.btn--danger`.
- **Expected:** tokens, for example `--danger-light` and `--danger-hover`.
- **Actual:** hard-coded values.
- **Evidence:** command above
- **Recommended change:** Add the tokens to `tokens.css` next to `--danger` and `--danger-shade`, and use them.

### UX-14: [Copy] The three new surfaces use different words for the same things
- **Type:** defect
- **Severity:** Low
- **Route to:** Designer (copy table), then Developer
- **Stage of origin:** 1 Design
- **Where:** `src/game/progress.ts:43`, `Account.tsx:89-90`, `:122-124`, `:157`, `:163`, `NewChallenger.tsx:132-133`, `Result.tsx:44`
- **Heuristic or guideline:** Nielsen 4 (consistency and standards); role card: "plain language and consistent terms"
- **What the user experiences:**

  | Concept | What the screens say |
  | --- | --- |
  | A 3–0 win | Lock condition "Win a match without losing a round"; Record "Perfect victories"; Fighter records column "Perfects"; recent-match tag and result badge "PERFECT"; progress unit "perfect wins". The condition never uses the word the record counts. |
  | Who you played | Result: "Rei Tamura vs Ji-woo Han (CPU · RustyCrane_53)". Account recent matches: "Ji-woo vs Dmitri (IronCrane_47)", with no "CPU", so it reads like a match against another player. |
  | Fighter names | Card: "Ana Beatriz Vilar" (mixed case). Select and account cards: "ANA BEATRIZ VILAR". |
  | No matches yet | Win rate shows a bare "–", which a screen reader reads as "en dash" or skips. |
- **Steps or proof:** innerText from `states.cjs`, `ranked.cjs` and `account.cjs twelve` (quoted above)
- **Expected:** one term per concept across select, card and account.
- **Actual:** as in the table.
- **Evidence:**
  - `shots/twelve-account-desktop.png`
  - `shots/crop-twelve-phone-recent.png`
  - `shots/ranked-card1-phone-done.png`
  - `shots/fresh-account-phone.png`
- **Recommended change:**
  - Condition: "Win a perfect match (no round lost)".
  - Recent matches: prefix the handle with "CPU ·" as the result screen does.
  - Pick one casing for names on cards.
  - Win rate with no matches: "No matches yet", or an `aria-label`.
  - Put the final strings in `design.md`'s copy table.

### UX-15: [Type size] What a locked fighter needs, and the delete warning, are the smallest text in the game at every size
- **Type:** defect
- **Severity:** Low
- **Route to:** Designer
- **Stage of origin:** 1 Design
- **Where:** `screens.css:116` (`.fighter-card-text` 8 px, used for the new condition and progress lines); `Account.tsx:382` (the delete warning uses `.field-hint`, 8 px, `screens.css:231`)
- **Heuristic or guideline:** SPEC "Players should always know what they are chasing"; Nielsen 8 (hierarchy); role card: "an interface people understand without instructions". Contrast passes (bone on ink-2 14:1; bone-dim 9.1:1), so this is legibility, not contrast.
- **What the user experiences:** The condition and the "4 of 5 wins" count sit at 8 px under a 14 px name, even on a 1280 px desktop. The one irreversible-action warning on the page is at hint size.
- **Steps or proof:** `sizes.cjs`:
  ```
  phone   {"select: lock condition":"8px","select: progress text":"8px","select: fighter name":"12px","account: delete warning":"8px",…}
  desktop {"select: lock condition":"8px","select: progress text":"8px","select: fighter name":"14px","account: delete warning":"8px",…}
  ```
- **Expected:**
  - The new key lines at least match the account page's body text: 10 px on a phone, 12 px from 700×520.
  - The delete warning in body text, not hint style.
- **Actual:** 8 px everywhere.
- **Evidence:** `shots/guest-select-desktop.png`, `shots/mid-select-land.png`, `shots/fresh-account-phone.png` (bottom)
- **Recommended change:**
  - `.fighter-card-condition, .fighter-card-progress`: 10 px, 12 px at ≥ 700×520.
  - Give the delete warning its own class: 10 px, `--bone`.

### UX-16: [Login] Focus drops to the page after a failed sign-in (pre-existing; PR 9 copies the pattern)
- **Type:** pre-existing defect. PR 9 doesn't change `Login.tsx`, but its account forms reuse the same `disabled={busy}` pattern (UX-1).
- **Severity:** Low
- **Route to:** Developer
- **Stage of origin:** 2 Build
- **Where:** `src/screens/Login.tsx:137`, `:141` (same at `e5af920`)
- **Heuristic or guideline:** WCAG 2.4.3, 2.4.7
- **What the user experiences:** as UX-1, on the sign-in form.
- **Steps or proof:** `loginfocus.cjs`, wrong password, Enter on Sign in: `login after failed sign-in: focus BODY | alert: [ "That email and password don't match an account." ]`
- **Expected:** focus kept, or moved to the error.
- **Actual:** `BODY`
- **Evidence:** output above
- **Recommended change:** the same fix as UX-1. Doing both together keeps the forms consistent; otherwise it's a backlog item.

### UX-17: [Select, guest] "Sign up to earn" looks like an action but isn't one
- **Type:** enhancement
- **Severity:** none
- **Route to:** Designer
- **Stage of origin:** 1 Design
- **Where:** `RosterCard.tsx:174`, `:195`
- **Heuristic or guideline:** Nielsen 7 (flexibility, shortcuts)
- **What the user experiences:** The amber line on all five locked cards is the only invitation, but it's plain text. To sign up, a guest goes Back, then Sign up on the title bar.
- **Steps or proof:** The `guest.cjs` ARIA snapshot shows `text: Locked Win 5 matches Sign up to earn` (no control).
- **Evidence:** `shots/guest-select-phone.png`
- **Recommended change:** Add one "Sign up to earn fighters" button under the grid for guests.

### UX-18: [Result] Three quick key presses clear a card in about 130 ms, and nothing records the unlock afterwards
- **Type:** enhancement
- **Severity:** none
- **Route to:** Designer
- **Stage of origin:** 1 Design
- **Where:** `NewChallenger.tsx:71-95`; `Result.tsx` (PR 9 removed the milestone 7 "Unlocked: …" status line)
- **Heuristic or guideline:** Nielsen 3 (user control and freedom), Nielsen 1
- **What the user experiences:** A player mashing Space through a finisher can blow through the reward moment, and the result screen doesn't say what they unlocked.
- **Steps or proof:**
  - `misc.cjs`: `two Space presses: dialogs open 1 phase done focus Continue`, then `third Space after 128 ms: dialogs open 0`.
  - `ranked.cjs`: after the cards, `RESULT text: … VICTORY | 3–0 | PERFECT | Saved to your account. | REMATCH | CHANGE FIGHTER | TITLE`.
- **Evidence:** `shots/ranked-result-after-cards-phone.png`
- **Recommended change:**
  - Ignore Continue activation for about 400 ms after the card completes.
  - Keep a short "Unlocked: Nok Chaiyo, Mei Lin Fok, Dmitri Volkov" line on the result screen once the cards close.

### UX-19: [Account] The "no matches" state has no way to start one
- **Type:** enhancement
- **Severity:** none
- **Route to:** Designer
- **Stage of origin:** 1 Design
- **Where:** `Account.tsx:149`
- **Heuristic or guideline:** Nielsen 10 (help); empty-state guidance
- **What the user experiences:** A new player reads "No ranked matches yet." and zeros throughout, and must find Back, then Play.
- **Steps or proof:** `states.cjs`: `FRESH: … RECENT MATCHES | No ranked matches yet. | …`
- **Evidence:** `shots/fresh-account-phone.png`
- **Recommended change:** Add a "Play ranked" button in the empty state that opens fighter select.

## What held up
- **Locked fighters in select:**
  - Black silhouettes on visible stages, name hidden. The condition is in plain words, with a count where countable.
  - Fresh account: "0 of 3 wins", "0 of 3 in a row", "0 of 7 fighters beaten".
  - Mid account: "4 of 5 wins", "2 of 3 in a row", "1 of 5 finishers", "4 of 7 fighters beaten".
  - The single perfect win shows no count. Guests see the condition plus "Sign up to earn".
  - Progress bars are `aria-hidden`, with the same information in text.
  - Evidence: `states.cjs` and `guest.cjs` output; `shots/guest-select-{phone,land,tablet,desktop}.png`, `shots/mid-select-{phone,land,tablet,desktop}.png`, `shots/fresh-select-phone.png`.
- **Real unlock flow:**
  - A ranked 3–0 unlocked Nok, Mei Lin and Dmitri. The cards ran in roster order: "Unlocked 1 of 3" to "3 of 3".
  - The result `main` was `inert` while cards showed. Focus went to the "Victory" heading after the last card.
  - All three were pickable in select afterwards.
  - Evidence: `ranked.cjs`; `shots/ranked-card1-phone-done.png`, `shots/ranked-select-after-phone.png`.
- **The card fits without scrolling** on all four viewports and at 640×400 (`dialogScroll 0`). The longest name stays on one line (281 px on a phone). Continue is 44 px or more tall. Evidence: `lab.cjs`, `misc.cjs`; `shots/card-{ana,ravi}-{phone,land,tablet,desktop}-done.png`, `shots/card-ana-zoom200.png`.
- **Card focus and dismissal:**
  - At completion focus moves to Continue with a visible 4 px cool ring (`fv=true`), and Tab stays in the dialog.
  - Escape dismisses at any beat. A tap during the beats finishes the card; a tap on the backdrop when done does nothing.
  - Reduced motion: the card opens finished (`{"phase":"done","still":true,"running":[],"focus":"Continue"}`).
  - Timeline for Ana: stage, enter, pose, name, art, banner, done by 4.2 s.
  - Evidence: `lab-keys.cjs`, `misc.cjs`; `shots/card-tetsuya-phone-reduced.png`, `shots/card-ravi-desktop-continue-focus.png`.
- **Contrast** (computed from tokens):

  | Text | Ratio |
  | --- | --- |
  | bone-dim on ink-2 | 9.11 |
  | bone on ink-2 | 14.0 |
  | signal on ink | 12.17 |
  | signal on ink-2 | 10.82 |
  | danger errors on ink-2 | 4.64 |
  | danger errors on ink | 5.21 |
  | black on the danger button | 5.63 |
  | PERFECT tag | 12.17 |
  | cool focus ring on ink | 11.57 |
  | cool focus ring on ink-2 | 10.29 |
  | input borders | ≥ 9.1 |

  The banner is the only failure (UX-2).
- **Automated checks:** axe-core 4.14.1 found 0 violations on the account page (phone and desktop), guest and ranked select, and the card. All account controls are at least 44 px tall (`account.cjs` target list).
- **Account states:**
  - Loading: the Fighter records and Recent matches sections show "Loading…" while the record and roster draw from the profile.
  - Error: Try again recovers.
  - Empty: "No ranked matches yet.", win rate "–".
  - Normal, 12 matches: the 10 newest first, PERFECT tags, and the win or loss shown as both a word and a coloured stripe, not colour alone.
  - No starter goes to the starter pick. A guest at `/account` goes to the title.
  - Evidence: `states.cjs`, `nostarter.cjs`; `shots/mid-account-loading-phone.png`, `shots/mid-account-error-phone.png`, `shots/twelve-account-*.png`.
- **Form messages:** all are clear sentences (`forms3.cjs`).
  - Handle: "Handles are 3 to 16 letters, digits or underscores.", "That handle isn't allowed. Try another.", "That handle is taken. Try another.". A case-only rename works.
  - Password: "Enter your current password.", "The new passwords don't match.", "Passwords need at least 8 characters.", "That isn't your current password.", "That's your password already. Choose a new one.", and "Password changed." with the fields cleared.
  - Delete: "That isn't your password.", "Deleting…", then the title with "Your account has been deleted." The database shows 0 users and 0 profiles for the account.
  - The confirm label updates after a rename and shows the handle in its own case.
- **Reachability and Back:**
  - The Account button is in the title bar at every size (`shots/twelve-title-*.png`).
  - The top and bottom Back buttons return to the title with focus on the logo. Browser Back and Forward move on and off `/account`.
  - From a bookmark, Back goes to the title. Sign out from the account page lands on the guest title.
  - Evidence: `keyboard.cjs`, `states.cjs`.
- **Responsive and zoom:**
  - No horizontal overflow at 360, 844, 768 and 1280 (account and select), or at 640×400.
  - Text-spacing overrides (WCAG 1.4.12) lose no content. Nit: the card's one-line name pushes the stage a few pixels past the card frame (`shots/spacing-card-phone.png`).
- **16-bit language:** pixel frames, bevelled buttons, whole-pixel borders, `steps()` animations, and the same card component in select and account.

## Improvements needed
| ID | Title | Type | Severity | Route to | Effort (S/M/L) |
| --- | --- | --- | --- | --- | --- |
| UX-1 | Focus dropped to the page after Save handle / Change password / Delete / Try again | defect | Medium | Developer | M |
| UX-2 | NEW CHALLENGER banner 4.42:1 on phones | defect | Low | Designer → Developer | S |
| UX-3 | Banner and name in synthesized bold | defect | Low | Developer | S |
| UX-4 | Scrollbar flash and stage outside the card during the slide-in | defect | Low | Developer | S |
| UX-5 | Card keys: Tab inert; modifiers and F5 skip and are swallowed | defect | Low | Developer | S |
| UX-6 | Long handle breaks mid-word in the account heading (tablet: over 10 characters) | defect | Low | Developer | S |
| UX-7 | Technical text in account error messages | defect | Low | Developer | S |
| UX-8 | Profile error at /account has no Try again | defect | Low | Developer | S |
| UX-9 | Silent disabled Delete button; fields not marked invalid on the password and delete forms | defect | Low | Developer | S |
| UX-10 | Account page scrolls sideways at 320 px (1.4.10) | defect | Low | Developer | S |
| UX-11 | /account keeps the generic page title; arrival announces only the handle | defect | Low | Developer | S |
| UX-12 | Handle maxLength counts trimmed spaces; silent truncation | defect | Low | Developer | S |
| UX-13 | Hard-coded danger-button colours outside tokens.css | defect | Low | Developer | S |
| UX-14 | Inconsistent copy: perfect terms, CPU marker, name casing, bare "–" | defect | Low | Designer → Developer | S |
| UX-15 | Lock condition, progress and delete warning at 8 px | defect | Low | Designer | S |
| UX-16 | Login drops focus after a failed sign-in | pre-existing defect | Low | Developer | S |
| UX-17 | Guest "Sign up to earn" isn't actionable | enhancement | none | Designer | S |
| UX-18 | Input guard on the card; keep an "Unlocked:" line on the result screen | enhancement | none | Designer | M |
| UX-19 | "Play ranked" action in the account empty state | enhancement | none | Designer | S |
