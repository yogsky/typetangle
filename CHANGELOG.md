# Changelog

## 0.2.3

- Icon: transparent outer background, higher resolution.
- Tighter README.

## 0.2.2

- Plain hyphen in the extension name.

## 0.2.1

- "Try an example" now shows a realistic API-to-form mismatch with five nested differences.

## 0.2.0

- New: **TypeTangle: Try an example** opens a scratch file with three differences behind one error. Offered once after install, and from the empty panel.
- Changed: the status bar and panel now tell apart a clean file, errors TypeScript's own message already covers, and errors TypeTangle doesn't explain.
- Fixed: overlapping text in a narrow panel.

## 0.1.2

- Fixed: a JSX attribute that a later spread may override is no longer reported.
- Fixed: unsaved text from a discarded or closed file no longer affects other files.
- Fixed: hover, panel and commands never use results from before your latest edit.
- Changed: **Report a problem** copies the report to the clipboard and opens a blank issue, with nothing from your code in the URL.
- Panel navigation works with the keyboard.
- The panel view and command now say "Differences".
- New name and description on the Marketplace.

## 0.1.1

- Sharper icon.

## 0.1.0

First public version.

- Hover that lists every missing or mismatched property as flat full paths from the root (muted prefix, bold leaf), clustered by top-level property, with long paths elided in the middle.
- Arrays written as literals report the element index (`items[2].price`); a problem repeated in more than three elements is shown once with a count.
- Bottom panel with Actual and Expected columns, colored types and a stacked layout for narrow panels.
- Optional end-of-line summary (off by default), optional CodeLens, copy report, report a problem.
- Union members are matched by their discriminant, with the closest member named.
- Handles deeply nested and recursive types, with a work budget so the editor never stalls.
- Notes when a project uses a different TypeScript version than the bundled one.
