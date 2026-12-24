# TypeTangle examples

Everyday type errors, one situation per file. In each, something changed on one side of a contract (an API, a schema, a
component, a library) and the code on the other side was not updated.

**In VS Code:** run `npm install` in this folder (zod, react-hook-form and React's types), open it with the extension installed,
and hover a squiggle. **Open comparison** shows every explained error of the file in the TypeTangle panel.

**From the repository root**, without VS Code:

    npm run show -- examples/01-order-api.ts    # what the hover, the panel and the report say
    npm test -- examples                        # checks every file here

| File | What happened | What it shows |
|---|---|---|
| `01-order-api.ts` | Orders API v2: guest checkout, refunds, amounts as decimal strings | Mismatches at several depths of one response |
| `02-zod-profile.ts` | A zod schema follows the API, the hand-written type does not | An inferred type against an interface; `null` is not `undefined` |
| `03-button-props.tsx` | The design system renamed a component's props | Several props of one element, one of which TypeScript does not mention yet |
| `04-cart-actions.tsx` | A reducer's action carries more than it did | A discriminated union: the action you meant is the one compared |
| `05-profile-form.tsx` | Shared react-hook-form fields use a newer form model | `Control<A>` against `Control<B>`, down to the fields |
| `06-app-config.ts` | Settings moved from environment variables to a typed file | A large object literal, with a key under its old name |
| `07-google-scopes.ts` | The app may only request narrower OAuth scopes | Long string literals |
| `08-product-page.tsx` | The shop API changed images, prices and stock | Props that arrive through a spread, typed by a zod schema |
| `09-api-errors.tsx` | The API client returns more kinds of errors | Which variants of a union fail, and which members of one |
| `10-session-moved.ts` | A session object was regrouped | "Property does not exist": where it is now, a similar name, or when it exists |
| `11-analytics-events.ts` | An analytics client was upgraded | One mistake on three lines; a wrong `return` |
| `12-invoice-email.ts` | Database rows go to a stricter mailer | The same argument on two lines; a literal widened to `string` |
| `13-chat-callbacks.ts` | A service changed its events | Callback parameters: what yours accepts against what it is given |
| `14-saved-settings.ts` | Saved settings are from an older version | Deep nesting |
| `15-invoice-table.ts` | A table grouped what it asks its loader for | Properties of an object with no name of its own |
| `16-map-coordinates.ts` | One map library replaced another | `[lng, lat]` against `{ lat, lng }`, both ways |
| `17-content-blocks.ts` | An editor block got a new shape | The variant a value's own `type` names |
| `18-select-options.tsx` | Labels became objects for translation | Attributes and children; half of a union |
| `19-left-to-typescript.ts` | An input's value is a string | Errors TypeTangle leaves alone, and an overloaded call |
| `20-icon-names.ts` | A helper takes options instead of a name | A union of 51 names as one row |
| `21-measure-text.ts` | A function's result moved into `size` | One change that breaks every use in its own way |

`test/examples.test.ts` pins what TypeScript and TypeTangle say about each file, and that adapting to the change clears it. After a
deliberate change, review the difference and run `npm test -- examples -u`. Edge cases that need artificial types belong in
[test/fixtures](../test/fixtures).
