# Changelog

## 0.32.1 — 2026-11-29

- The stop-working headline is the same size as the % to FI above it, instead of shouting over it.
- **The rule of 55 applies**, a new tick under Stopping work. Ticked, the headline uses the earlier date; unticked, it falls back to 59½ and says what confirming it with your plan would be worth. Either way the other date sits in the list beside it.
- **Assumptions is laid out in two tidy rows** instead of seven ragged sections: withdrawal and growth, saving and spending, and you; then stopping work, the mortgage and the windfall, and selling and moving. The windfall now sits with the mortgage, since clearing it is what it's for.
- The invested-account rows line up again, with "reach" as a column of its own rather than a dropdown squeezed onto the end.

## 0.32.0 — 2026-11-29

### FIRE Forecast
- **"When can you stop working?"** — a new card under the headline, answering the question the FI date doesn't: the earliest month you could stop earning and still cover every month to 100. Being able to afford it and being able to *reach* it are different things before 59½, so the card sorts your invested accounts into three tiers — reachable at any age (taxable, cash and a governmental 457), waiting for the rule of 55 (an employer 401(k)/403(b)/ORP, and only if you leave in or after the calendar year you turn 55), and waiting for 59½ (IRAs, Roth, HSA) — then walks the months forward and finds the first one that holds.
  - Each account is sorted by name, with a dropdown on every invested account in Assumptions to correct it.
  - Pre-tax withdrawals are grossed up at a tax rate you set, so the spending figure is what you actually keep.
  - Retiree health, vision and dental premiums are added from the month you stop until Medicare.
  - The windfall, mortgage payoff and house sale land on the dates already set under Your home.
  - Both readings of the rule of 55 are shown, since your plan may not offer withdrawals after you separate — the headline, and what it becomes without it.
- **Birth month**, new and optional under You. Without it every age-based date (55, 59½, Medicare, Social Security) lands in whichever month you filled the form in, which can be out by nearly a year. With it they land on the month you actually get there. Setting it also sharpens the Social Security bridge in the FI target.
- New Assumptions: health cover until Medicare, the Medicare age, and the tax on pre-tax withdrawals.

## 0.31.1 — 2026-11-29

- **Savings targets now ask for what Liquid Budget asks for.** A target was spread over one month too many, so every month's quick assign goals came out low (a $1,000 target dated 30 April asked for $200 a month in December instead of $250). Targets are now spread over the months between the end of the current one and the target date, rounded down to the cent, the way the app itself works it out — next month's "of …" in All Money Assigned now matches the app's Quick Assign total for that month.
- **Money to spare shows as a percentage over 100%** on next month's line (103%), instead of a separate "… to spare" note in the footer. The exact amount is still in the line's tooltip.
- The "set aside in …" line under next month is gone — the holding bucket is named in the tooltip.
- The footer under the bar no longer wraps mid-phrase in a narrow sidebar.

## 0.31.0 — 2026-11-29

- **Next month funded by a "Next Month" bucket.** A new option for Future assigned months, in the toolbar popup and in Settings. Next month's line in All Money Assigned can compare what a holding bucket holds with next month's quick assign goals, instead of counting what's already assigned to next month bucket by bucket. The bar, percentage and "still needed" follow from that, with what's left over shown once the month is covered.
  - The bucket is matched by name ("Next Month" by default, changeable in Settings), ignoring case and emoji. Archived buckets are skipped, and the bucket's own quick assign isn't counted as a goal.
  - If no bucket matches, the line says so and goes back to counting money assigned to next month.
  - Later months are unchanged.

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
