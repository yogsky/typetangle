# Launch plan

Nothing here has been sent or posted. Dates are a judgment call, not data.

## 1. Testers first (now to Jan 1)
5–10 TypeScript developers, using their own code, not the examples.

Ask:
1. Install it. What was the first thing you did, and did anything confuse you?
2. On your own error: did it change what you did next?
3. Was anything wrong or missing? (Most important.)
4. Where was it noise?
5. Would you keep it installed next week? Why not?

To measure whether the comparison is understood, rather than liked, run the 30-minute test in [usability-test.md](usability-test.md) with 8 of them.

Note for each: VS Code and TypeScript versions, whether they use another error formatter. Don't count "looks cool" as a yes.

## 2. "Send me your ugliest TypeScript error"
**Submit:** a small self-contained snippet that reproduces the error (no imports beyond public packages), what TypeScript said, and the package versions.

**Privacy:**
- Rename your domain: no real company, customer, product or endpoint names, no secrets, no real data.
- Don't send code you aren't allowed to share, including your employer's.
- Submit privately (direct message or email). A GitHub issue is public the moment you open it.

**Permission, asked separately, silence means no:**
- May we add the snippet to the public test suite?
- May we publish a before/after card from it?
- Credit you by name, or anonymously?

Withdrawal: we remove published cards and tests on request; copies others already made and git history can't be recalled.

**For each accepted case:** write the regression test first, fix if needed, then publish the card, including cases where TypeTangle did poorly and was fixed. Never invent a submission.

## 3. Gate before any public post
- [ ] 0.3.0 checked in real VS Code (example command, status bar, panel)
- [ ] Real recording made (see RECORDING.md)
- [ ] No open tester report of a wrong result

## 4. Rollout
| When | Where | Note |
|---|---|---|
| Tue Jan 5 | LinkedIn with the video | |
| Jan 6–7 | r/typescript | Read the sidebar rules first |
| Week of Jan 11 | Show HN | Write the text and replies yourself (HN bans AI-written comments); don't ask for upvotes |
| After feedback | This Week in React, TypeScript Weekly, creators | |

## 5. What to watch
Marketplace installs, issues with real repros, testers still using it after a week. No telemetry is added for this.
