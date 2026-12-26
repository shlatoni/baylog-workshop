# Baylog | Workshop job board

A local workshop service-desk prototype for a single adviser. Check in a vehicle, add parts or labour, track progress through the workshop, and review previous visits using its vehicle tag. The demo uses fictional data and stores amounts as integer fils (1/100 AED).

## Features

- Check-in with normalized vehicle tags and duplicate-active-order protection.
- Itemized parts and labour, exact totals, input limits and rejection of stale state changes.
- Four stages: Checked in → In service → Ready → Collected. Charges lock at Ready; collected orders are read-only.
- Search by vehicle tag and filter by stage.
- SQLite foreign keys, uniqueness constraints and persistent order history.
- Same-origin JSON API bound to localhost only.

## Technology stack and design

- **Backend:** Node.js HTTP and built-in SQLite; no framework or third-party runtime packages.
- **Frontend:** HTML, CSS and vanilla JavaScript.
- **Data model:** one vehicle tag groups many work orders; each order has line items. The SQL view calculates totals in fils.
- **Validation:** prepared SQL statements bind input as data; normalized tags and a partial unique index prevent duplicate active jobs. The API checks Host/Origin and input format for a local-only demo, not as a substitute for authentication.

## Requirements and installation

- Node.js 24 or newer (the app uses the built-in `node:sqlite` module).
- A recent browser. No npm packages or accounts needed.

Download or clone this repository, open a terminal in its root directory, then run:

```sh
node --test
node server.js
```

Open http://127.0.0.1:3040. Enter the fictional tag DEMO-17 and a service concern. Add two filters at AED 25.50 each; the total should be AED 51.00. Advance the order to Ready and Collected. Restart the server to review the saved history, then create a second visit for the same tag. Stop the server with Ctrl+C when finished.

## Project structure

| File | Purpose |
| --- | --- |
| `server.js` | Local HTTP server and request validation |
| `store.js` | SQLite persistence and workshop business rules |
| `schema.sql` | Strict relational tables, uniqueness, foreign keys and totals view |
| `index.html` | Responsive browser interface |
| `store.test.js` | Unit tests for state transitions and input boundaries |
| `http.test.js` | HTTP integration test, including save and restart |
| `browser_test.py` | Optional real Chromium UI smoke test |

## Testing

`node --test` runs eight isolated in-memory store tests and one HTTP integration test in a temporary directory. Stop your own running Baylog server before testing so port 3040 is available; do not terminate unrelated processes. The original application database is not used.

**Verified on Node.js 24.24.0 (26 December 2026):** 9 tests passed, 0 failed. The HTTP test covers restart persistence, totals, duplicate protection, stale actions, rejected cross-origin requests, invalid media type, invalid JSON and oversized requests. The added store test confirms normalized tags and SQL-like input are handled as data.

For the optional browser test, install Python 3 and Playwright in an isolated virtual environment, install its Chromium browser, and run:

```sh
python -m venv .venv
# Activate the virtual environment as appropriate for your shell.
python -m pip install playwright
python -m playwright install chromium --only-shell
python browser_test.py
```

The script starts and stops only its own temporary Baylog server and uses a temporary SQLite database. Set `CHROMIUM_PATH` if using an existing Chromium executable. **Previously verified in Chromium 158.0.8127.0 (25 December 2026):** the browser smoke test passed check-in, invalid tags and quantities, duplicate vehicle protection, amount calculation, stage transitions, search, filtering, saved history after restart and repeat visits. No uncaught page errors were reported. The screenshot below was captured from the running application using fictional orders. Application source was unchanged in the 26 December audit; the Chromium suite was not rerun because the current environment lacks a browser executable.

![Baylog workshop board showing fictional repeat visits](docs/screenshot.png)

## Known limitations

This is a single-adviser local prototype, not a production service. No authentication, user roles, billing, payment processing, tax computation, cancellation or editing of saved items. Do not expose it to a network or enter customer data. Stop the server before copying the generated local `workshop.db` for backup. Very large workloads and multi-process use have not been benchmarked.

## Provenance

AI-assisted portfolio implementation based on a project brief. This repository contains demonstration code, not an original course submission or a deployed service.
