# TypeTangle playground

A static page that runs the extension's analyzer (`../src`) in a Web Worker. **Not deployed anywhere yet.**

```bash
npm run playground         # build into playground/dist
npm run playground:check   # typecheck, build, and test the built worker
python3 -m http.server -d playground/dist 8080   # preview at http://localhost:8080
```

- One editable file; only `zod` and `react` can be imported.
- No backend, sign-up, analytics or storage. After the page loads it makes no requests.
- The page's Content-Security-Policy blocks connections; it does not apply inside the worker, so the worker removes `fetch`, `XMLHttpRequest`, `WebSocket` and friends itself.
- A static host may log ordinary page requests (IP, browser). The code you type is never part of them.
- `dist/THIRD-PARTY-LICENSES.txt` must be published with the site.
