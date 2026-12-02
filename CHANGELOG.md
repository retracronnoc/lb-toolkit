# Changelog

## 0.36.0 — 2026-12-02

### Pacing
- **"Running out" no longer panics on the 2nd of the month.** The projection for a bucket you spend from often was `spent ÷ days elapsed × days left` — a rate fitted to two days of data and multiplied by twenty-nine. One grocery run and a dinner out read as a $2,424 grocery month and a $2,094 dining month, and the card filled up with buckets that were perfectly fine.
- **The projection now leans on the bucket's own history early in the month.** Each bucket is measured against the same point in its last 6 months (spent so far ÷ usually spent by this day), and that ratio is shrunk back toward a normal month by how little of the month has happened: `w = day ÷ (day + 7)`. A week of the current month carries the same weight as the history, so the 2nd is mostly history, the 25th is mostly now, and by month end it has converged on what actually happened. On the numbers above: $748 and $424 instead of $2,424 and $2,094.
- **A run-out date now has to be earned.** Already overspent, and sunk by a scheduled transaction, are facts and still show from day one. A run-out predicted from pace alone is an inference, and it's held back until a week of the month has gone by.
- **New "Running hot" line at the foot of the card** for buckets above their usual pace that it's still too early to call, with how far above they are. The signal without the alarm.
- The "Why" column says what the month is heading for (`Heading for $612 this month`) rather than a daily rate fitted to a few days.

## 0.35.2 — 2026-11-30

### Tennessee
- **The bucket bars and the Available pills are Lady Vol Blue again.** Turning `--success` orange in 0.35.1 took the color much too far, and it put near-black text on a bright orange fill in every pill in the Available column, which is the harshest pairing in the palette. Blue fill with white on it reads far more easily, and orange was never going to carry text well.
- The warm tints under category rows, summary rows, hover and selection were eased back a step.
- The division is now plain: orange for identity — selection, primary actions, the active tab, the warm paper — and Lady Vol Blue for status.

## 0.35.1 — 2026-11-30

### Tennessee
- **The light sidebar is readable.** It was Smokey at full strength, on the theory that the sidebar paints its text from `--sidebar-foreground`. It doesn't — Liquid Budget's nav labels come from plain `--foreground`, so dark Smokey type was landing on a dark Smokey panel. The sidebar is now a light Smokey tint with the orange selection pill on top.
- **More orange through the budget.** The bucket progress bars and the pills that follow them read from `--success`, which was Lady Vol Blue; it's Tennessee Orange now, so the whole table carries the color instead of just the sidebar and the tabs. The warm tints behind category and summary rows, hover, selection and the page ground were all pushed further toward orange too.
- Lady Vol Blue stays on the headline figures — Days of Buffer, age of money, % to financial independence — which keeps orange meaning identity rather than status.
- "Fully funded" and the age-of-money arrow now take the readable success tone rather than the fill color, so they stay legible whatever a theme sets `--success` to.

## 0.35.0 — 2026-11-30

- **A Tennessee color theme**, from the university's published brand values: Tennessee Orange `#FF8200`, Smokey Gray `#4B4B4B`, Anthracite (PANTONE 447 C) and Lady Vol Blue (PANTONE Process Blue C, which has no published hex — the sRGB rendering of that ink is used).
  - Light: white cards on warm paper, the sidebar in Smokey at full strength, orange for selection and primary actions.
  - Dark: Anthracite as the ground with orange at full strength on top of it.
  - Orange never carries text. UTK states that it "does not meet accessibility standards for typography on the web", so it fills, selects and underlines, and whatever sits on it is dark. The brand also says black isn't in the palette, so the darkest ink here is Smokey.
  - Lady Vol Blue does the money-in and on-track work, which keeps orange free to mean identity rather than status.
  - Colors only: no marks, wordmarks or endorsement.

## 0.34.1 — 2026-11-30

- The three headline figures in the right-hand panel now share one colour. Days of Buffer was already the app's inflow blue; age of money was black, and % to financial independence only turned blue once you'd reached it.

## 0.34.0 — 2026-11-30

### Days of Buffer
- **Age of money**, below the buffer on the same card: how long the money in the group has been sitting there, the change against last month, and six months of bars. The cog can turn it off.
  - It's the *average age of every dollar you hold*, not YNAB's average of the last ten outflow transactions. YNAB's window is a count of events rather than a stretch of time, so one large purchase is both a tenth of the average and the thing that burns through months of old income at once — it drags the readings after it as well. Here a large purchase moves the figure only by the income it genuinely used up, and splitting it into thirty payments changes nothing.
  - It isn't the age of your oldest dollar either. That climbs a day per day and drops a whole pay period the moment your spending reaches past another paycheck, which over a year of real data reads 63, 94, 91, 94, 63, 63, 62 — a sawtooth about when you looked, not what you spent.
  - The bars start a little under the lowest month rather than at zero, so six readings between 25 and 40 days show their shape. Hover for the month-by-month numbers.

## 0.33.0 — 2026-11-30

### All Money Assigned
- **Being more than a month ahead now rolls over.** With a "Next Month" holding bucket, the bucket used to show one line that ran past 100% when it held more than next month asked for. It now fills next month first, stops that month at 100%, and moves what's left on to the month after — which gets a line, a bar and a percentage of its own, drawn exactly like next month's. Anything still over rolls on again, up to three months out.
  - A month is only listed once the one before it is covered, so a second month appearing means you really are two months ahead.
  - The amount on each line is that month's share of the bucket, so the lines add up to what it holds.
  - A covered month's footer is just "Fully funded" now; the figure was already on the line above it.
- **The Assignments list opens on load.** These lines sit under Assignments, and the widget used to start with neither list open. It's opened once a page — after that it's yours to close.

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
