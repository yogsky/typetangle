# Usability test

Does TypeTangle help people understand a type error correctly? About 30 minutes per person, one at a time, with someone watching.
**Nobody has taken it yet.**

With eight people this finds problems. It does not prove a percentage, and must not be quoted as one.

## Prepare

```
npm install
npm run usability        # 8 people; add "-- 12" for another multiple of 4
npm run package
```

This writes `out/usability/code/` (scenarios from `test/fixtures/`, comments blanked because they give the answers away) and
`out/usability/scores.csv` (every person's order, ready to fill in). It never overwrites a score sheet.

Make two VS Code profiles so nobody's own extensions or settings interfere:

```
code --profile "Test TypeTangle" --install-extension typetangle.vsix
code --profile "Test TypeTangle" out/usability/code
code --profile "Test TypeScript" out/usability/code
```

Open the scenario's file yourself, wait for the red underline, and put the cursor elsewhere. Undo any edit between people.

## Who

Eight people who write TypeScript most weeks and have not seen TypeTangle or these examples. Note years of TypeScript and whether they use
another error formatter.

## Order

Each person does three scenarios with TypeScript only and three with TypeTangle, after one practice scenario for each.

| Group | First half | Second half |
|---|---|---|
| 1 | TypeScript only, set A | TypeTangle, set B |
| 2 | TypeScript only, set B | TypeTangle, set A |
| 3 | TypeTangle, set A | TypeScript only, set B |
| 4 | TypeTangle, set B | TypeScript only, set A |

People 5 to 8 repeat the groups with the scenarios inside each set reversed. So each scenario is seen equally often with each
presentation, and equally early and late. The sets are matched by kind: several mismatches (A1, B1), a union where an object is
needed (A2, B2), callbacks (A3, B3). They are not equally hard, which is why everyone swaps.

## Say this

> I'm testing the error messages, not you. I'll point at an error. Read it as you normally would, hover and click whatever you
> like, but don't change the code. Take the time you need: being right matters, being fast doesn't. Think out loud if it feels natural.

Before the TypeTangle half, add only: "In this half an extension called TypeTangle is installed." Do not explain or demonstrate it.
How people find their way is part of what is tested.

## For each scenario

1. Point at the line and start the clock: **"What doesn't fit here? Tell me everything that would have to change."**
2. Stop the clock when they say they are done, or at three minutes.
3. Then ask about the one item in the key: **"What does the code have there, and what is required?"** Not timed.

Do not help, confirm or correct. If they ask, say "what would you expect?"

Write in `scores.csv`:

| Column | What |
|---|---|
| `seconds`, `timed_out` | time to "done"; `yes` if stopped at three minutes |
| `found`, `in_key` | how many items of the key they named; the total is filled in |
| `wrongly_named` | things named that were fine |
| `has_right`, `needs_right` | `yes` or `no` for each half of question 3 |
| `sides_swapped` | `yes` if they gave what the code has as what is required, or the reverse |
| `panel_opened` | `yes`, `no`, or `looked` if they searched for it and gave up |
| `notes` | pauses, rereading, wrong turns, words they stumbled on, in their own words |

## Answer key

Written from the source, not from TypeTangle's output. `test/usability.test.ts` proves it with the compiler: making every change clears the
error, leaving one out does not.

| | Line | Has to change | Question 3 | Has | Required |
|---|---|---|---|---|---|
| P1 | `17-closest-variant.ts` 22 | status; total | total | a string | a number |
| P2 | `11-repeats-and-returns.ts` 25 | custom; locked | locked | a string | a boolean |
| A1 | `01-order-api.ts` 26 | id; status; customer.email; customer.address.zip; customer.address.geo.lng; items: price; items: tags; meta values | status | may be "refunded" | "open", "paid" or "shipped" |
| B1 | `02-zod-vs-api.ts` 23 | id; email; address.zip; address.geo.lng; roles; createdAt | roles | any strings | "admin" or "user" |
| A2 | `12-function-arguments.ts` 14 | the argument itself | the argument of shortcutFor | a CommandId (one of the names) | an object with an id that is a CommandId |
| B2 | `20-large-union.ts` 20 | the argument itself | the argument of keysFor | a MenuAction (one of the names) | an object with a name that is a MenuAction |
| A3 | `13-callbacks.ts` 10-11 | onRoleChanged: what it returns; onRoleChanged: event.memberId; onRoleChanged: event.changes; onRemoved: memberId | memberId in onRoleChanged | the callback accepts a number | it will be given a string, so it must accept one |
| B3 | `18-jsx-content.tsx` 18 | title; selected; onHover: id | id in onHover | the callback accepts a string | it will be given a number, so it must accept one |

Accept any wording that shows they understood. For A3 and B3, "it gets a string but takes a number" is right.

## At the end

1. **"Which presentation felt easier to understand, and why?"** Write down the reason word for word. "No difference" is an answer.
2. "Was there a moment where either one misled you?"

## Read the results

In this order, comparing the same scenario across presentations:

1. **Accuracy:** found out of key, wrongly named, both halves of question 3 right, sides swapped.
2. **Friction:** what two or more people stumbled on, and where.
3. **Time:** the median for scenarios answered fully right, always beside how many those were. Never average in a timeout, and
   never report a faster time that came with lower accuracy as an improvement.
4. **Preference,** with the reasons. If it disagrees with accuracy, accuracy wins.

Change the interface only for:

- any swapped Actual and Expected, or anything stated that turned out to be false, even once;
- something two or more people stumbled on.

Write the rest down and leave it.
