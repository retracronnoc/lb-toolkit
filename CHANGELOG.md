# Changelog

## 0.30.0 — 2026-11-29

### Goals
- **Reorder goals** with the ▲ ▼ buttons on each card. The order is saved and synced with the rest of your settings.
- **Archived buckets** no longer count toward a goal's balance or plan, and they're hidden from the card. Their past balances stay in the 12-month history, so money you moved out of them into the goal's other buckets doesn't look like a drop. A note on the card has a **Remove from goal** link, and the editor lists archived buckets so you can untick them.
- **Choose how each goal is projected:**
  - **Your plan**: quick assigns, money already assigned to coming months, and scheduled transactions in the goal's buckets.
  - **Last 12 months**: the earlier average-change pace.
  - **Custom amount**: a monthly amount you pick.
- **What to put in:** with a target date, a goal shows the monthly amount needed and whether your plan covers it (or how much it's short). Without a date, it shows what it takes to finish in one or two years. The top of the page shows what your plans put in and what goals with target dates need.
- The bucket table shows each quick assign and what the plan puts in per month, and the goal editor shows quick assigns next to bucket names.

### Everywhere else
- The FIRE Forecast and Goals pages keep your scroll position when you change a setting.
- FIRE Forecast: "How much the assumptions matter" gives your own withdrawal rate and real return a column and a row of their own, so the highlighted cell is exactly your plan (it used to pick the nearest standard cell).
- FIRE Forecast: a tidier growth-chart legend, and the page footer now uses the Toolkit's name.
- Pacing: quick assign suggestions say "Ran out in 3 of 12 months" instead of "Ran out in 3 months".

### Repository
- New README with screenshots from a demo budget (including each Pacing and FIRE Forecast card), this changelog, tests for the Goals math (`tests/goals.test.js`), and a `.gitignore` that keeps `settings.json` out of git.

## 0.29.0
- The FIRE target counts loans as what it takes to clear them (the cheaper of the balance and the remaining fixed-dollar payments at your return), not 25× their payments.
- Home plan on FIRE Forecast: use a windfall to clear the mortgage, and/or sell and move (rent or buy smaller) in a chosen year.

## 0.19 – 0.28 (highlights since 0.18.2)
- **FIRE Forecast** and **Goals** pages, merged in from the standalone Retirement Horizon extension, each with its own switch.
- The **Retirement Horizon** widget uses the FIRE Forecast model, so its numbers match the page.
- FIRE Forecast:
  - 6/12/24-month windows for spending and savings rate.
  - Savings buckets and loan principal can count as saving.
  - "Money lasts" with and without growth replaces Days of Buffer on the page.
  - A clearer sensitivity grid.
- **Color themes:** Beach and Sunset, each in light and dark.
- **Settings across computers:** `settings.json` in the extension folder (for Brave and synced-drive setups), plus downloading and loading a settings file. The manifest `key` keeps the extension ID the same everywhere.
- **Pacing:** "Spent so far" is net of refunds and reimbursements, matching Reports.
- **All Money Assigned:** next month shows the amount still needed, with a divider below.
- **Reports:** a roomier header row.
