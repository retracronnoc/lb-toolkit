# Toolkit for Liquid Budget (Unofficial)

A browser extension that adds pages, widgets and small tweaks to the [Liquid Budget](https://www.liquidbudget.com) web app: a **Pacing** page for the current month, a **FIRE Forecast** page, a **Goals** page, **Days of Buffer** and **Retirement Horizon** widgets, a **Cash Flow** chart in Reports, extra color themes and more. Every feature has its own on/off switch in the toolbar popup.

> [!NOTE]
> **Unofficial.** This project is not made, endorsed or supported by Liquid Budget. It only reads your data. It never changes your budget, and it only talks to liquidbudget.com.

![FIRE Forecast page](docs/screenshots/fire-forecast.png)

<sub>All screenshots use a made-up demo budget, shown with the Toolkit's Sunset theme unless noted.</sub>

**Contents:** [Tour](#tour) · [Features](#features) · [Install](#install) · [API token](#setup-developer-api-token) · [Settings across computers](#settings-across-computers) · [Privacy](#privacy) · [How the numbers work](#how-the-numbers-work) · [Development](#development) · [Changelog](CHANGELOG.md)

## Tour

### Pacing

How this month's spending compares with your usual pace by the same day, what's still scheduled, the buckets about to run out, and how far your checking balance stretches until next payday.

![Pacing page](docs/screenshots/pacing.png)

### FIRE Forecast

A long-term forecast to financial independence built from your own budget: progress to FI, the date (and your age) you get there, coast FI, a growth-vs-target chart, what-if sliders, spending and savings-rate history, a debt payoff timeline and a sensitivity grid.

![FIRE Forecast: what-ifs and the spending retirement must cover](docs/screenshots/fire-forecast-details.png)

### Goals

Goals made of any buckets, such as an Emergency Fund built from two reserve buckets. Each one shows progress and when you'll reach it on your quick-assign plan, at last year's pace or at an amount you pick. Add a target date to see what you need to put in each month and whether your plan covers it.

![Goals page](docs/screenshots/goals.png)

### Right-panel widgets

<table>
<tr>
<td width="300" valign="top"><img src="docs/screenshots/budget-sidebar.png" width="290" alt="All Money Assigned with future months, Days of Buffer and Retirement Horizon in the right panel"></td>
<td valign="top">

- **All Money Assigned** gets a line for each coming month with money in it. Next month shows a bar and the amount still needed to fund its quick assigns.
- **Days of Buffer**: how long your Liquid accounts would last at your recent spending.
- **Retirement Horizon**: the FIRE Forecast headline numbers. It uses the same model and settings, so the two always agree.
- Cards in the right panel can be dragged into any order.

</td>
</tr>
</table>

### Cash Flow in Reports

A Sankey chart of the month: income → budget → categories → buckets, with pending and scheduled amounts striped.

![Cash Flow tab in Reports](docs/screenshots/cash-flow.png)

### Themes and dark mode

<table>
<tr>
<td><img src="docs/screenshots/theme-beach.png" alt="Goals page with the Beach theme"></td>
<td><img src="docs/screenshots/dark-mode.png" alt="FIRE Forecast with the Sunset theme in dark mode"></td>
</tr>
<tr>
<td align="center"><sub>Beach</sub></td>
<td align="center"><sub>Sunset, dark mode</sub></td>
</tr>
</table>

### Toolbar popup

<table>
<tr>
<td width="300" valign="top"><img src="docs/screenshots/popup.png" width="280" alt="Toolbar popup with a switch for each feature"></td>
<td valign="top">

Every feature has its own switch, and changes apply to open Liquid Budget tabs right away. Features marked **API** need a read-only Developer API token (see [Setup](#setup-developer-api-token)). Everything else reads data through your signed-in Liquid Budget session.

<sub>Shown in full here. The real popup is capped at 600px tall and scrolls.</sub>

</td>
</tr>
</table>

## Features

### Budget screen

| Feature | What it does |
|---|---|
| **Pacing page** | A left-menu page (after Projections) about the current month. It counts every transaction dated this month, including pending and scheduled ones. A verdict banner (Calm, On track, Watch, Faster than usual) compares spending so far with your usual range by this day over the last 6 months. The cumulative spending chart shows that usual band and last month's line. The page also lists buckets projected to run out before month end, how each compares with its usual spend and how often it ran out recently, and everything still to come this month. "Spent so far" is net of refunds and reimbursements, so it matches Reports. |
| **Cash until next payday** | On Pacing: follows the balance of the accounts you pay from (checking by default, archived accounts left out) day by day, from today up to the day before next month's first paycheck. That keeps first-of-the-month mortgage and loan payments in view without counting the paycheck. It includes card payments, transfers to savings, loan payments, bills and income, and shows a balance chart, the lowest point, how much you can spend from checking now and after payday, and every transaction still to come. |
| **Quick assign suggestions** | At the bottom of Pacing. Compares each bucket's quick assign with what you actually spent over the last 6 or 12 months, and suggests raising, lowering or setting it. Each suggestion comes with a reason and a small bar chart of monthly spending. Savings buckets are never told to lower, and top-off or minimum quick assigns are only ever raised. Any suggestion can be hidden. |
| **FIRE Forecast page** | A long-term forecast to financial independence built from your budget data:<br>• progress to FI with Lean / regular / Fat milestones<br>• what a safe withdrawal pays today<br>• your FI date (and age), coast-FI date and an on-track verdict<br>• a growth-vs-target chart in today's dollars (or nominal); its target line steps down when Social Security starts and as loans are paid off<br>• what-if sliders (cut spending, save more, part-time income)<br>• spending stacked by category over 6, 12 or 24 months<br>• savings-rate history and an "if your savings rate were" table<br>• how long everything would last if the income stopped, with and without growth<br>• a debt payoff timeline: scheduled transfers first, then Liquid Budget's liability-projection payment<br>• a withdrawal-rate × real-return sensitivity grid<br>• a one-time windfall and a home plan: clear the mortgage with the windfall, and/or sell and move (rent or buy smaller) in a chosen year<br><br>Loans count toward the FI target as what it takes to clear them: the cheaper of the balance and the remaining fixed-dollar payments at your return. They don't count as 25× their payments, since loan payments don't rise with inflation and they end. Every assumption is on the page and saved per budget: withdrawal rate, FI multiple, return, inflation, money saved outside the budget, age / retirement age / Social Security, which accounts count as invested, which categories count as spending and which are essential, and which buckets are really savings. |
| **Goals page** | Saved goals made of any buckets, in the order you set with the ▲ ▼ buttons. Each goal shows a progress bar, the amount to go and when you'd get there. You choose how it's projected:<br>• **Your plan**: each bucket's quick assign, or what's already assigned to a coming month if that's more, plus scheduled transactions in those buckets<br>• **Last 12 months**: the average monthly change<br>• **Custom amount**: a monthly amount you pick<br><br>With a target date, a goal shows what you'd need to put in each month and whether your plan covers it. Without one, it shows what it takes to finish in one or two years. Archived buckets aren't counted (their past balances stay in the 12-month history), and you can remove them from the card or the editor. Each goal also has a 13-month history and projection chart and a per-bucket table with each quick assign. |
| **Days of Buffer** | A right-panel widget: how many days an account group (Liquid by default) would last at your average daily spending over the last 90, 180 or 360 days. It can subtract credit card balances first. |
| **Retirement Horizon** | A right-panel widget with the FIRE Forecast page's headline numbers: % to FI, invested vs. target, the safe withdrawal per month and per year, saving rate, FI in, coasting, Lean FI, and how long your money would last if you stopped working. It uses the same model and settings as the page, so the figures always agree. The cog opens the page's Assumptions. |
| **Future assigned months** | In All Money Assigned: one line per future month with money assigned, each showing the percentage of that month's quick assign goals already funded. Next month gets a progress bar and the amount still to assign before its goals are met, and it shows even when nothing has been assigned to it yet. |
| **Available includes upcoming** | A calendar-clock toggle in the Available column header. While it's on, each bucket's Available has later-this-month transactions taken out. |
| **Rearrange right panel** | Hover a right-panel card's header and drag the grip at its left to move the card, or focus the grip and use the arrow keys. This works for All Money Assigned, Overview, History and the Toolkit widgets. The order is saved separately for the budget view and for a selected bucket. Budget Errors and Bucket Warning stay pinned at the top (a setting). **Reset panel order** in settings puts the cards back. |
| **Highlight budget errors** | Makes warning bars such as Budget Overdraft larger and tinted red. |

### Reports

| Feature | What it does |
|---|---|
| **Include all transactions** | The Overview's Inflow and Outflow bars get a striped extension for this month's pending and scheduled transactions. Monthly Net and the Liquid Budget total are updated to match. |
| **Cash Flow tab** | A new Reports tab with a Sankey chart of the month: income sources → Budget → categories → buckets. Pending and scheduled amounts are striped, and you can step between months. |

### Display

- **Color themes**: Beach and Sunset palettes for the whole app, each with a light and a dark version that follow the app's light/dark switch. "App default" leaves Liquid Budget's own palette alone.
- **Compact left menu**: tighter rows from Budget to Recurring Transactions.
- **Hide Net Worth**: hides the Net Worth card in the sidebar.
- **Hide currency symbol**: shows amounts everywhere without the $ (or your budget's currency symbol).
- **Thicker month dividers**: a bolder line between months in transaction lists.

## Install

The Toolkit isn't in the Chrome Web Store. You load it as an unpacked extension, which works in Chrome, Brave, Edge and other Chromium browsers.

1. Download the latest `toolkit-for-liquid-budget-x.y.z.zip` from [Releases](../../releases), or clone this repository.
2. Unzip it into a folder where it can stay. The browser loads the extension from that folder.
3. Open the extensions page (`chrome://extensions`, `brave://extensions` or `edge://extensions`) and turn on **Developer mode**.
4. Click **Load unpacked** and choose the folder that contains `manifest.json`.
5. Open Liquid Budget and reload the page.

**To update:** replace the folder's files with the new version, click the reload icon on the extension's card, then reload Liquid Budget. Your settings stay, because the extension ID doesn't change (see [Settings across computers](#settings-across-computers)).

## Setup: Developer API token

Pacing, Days of Buffer and Available includes upcoming read your budget through Liquid Budget's Developer API:

1. In Liquid Budget, go to **Developer → API Tokens** and create a **read-only** token. It starts with `lbro_`.
2. Click the extension's toolbar icon, open **Settings & API token**, paste the token and save.

The token is kept in this browser's extension storage (`chrome.storage.local`). It isn't synced to other browsers, and it's only ever sent to liquidbudget.com. The other features read data with your signed-in Liquid Budget session and don't need a token.

## Settings across computers

The manifest carries a `key`, so the extension gets the same ID wherever it's loaded unpacked. All feature settings live in `chrome.storage.sync` under that ID: switches, color theme, Days of Buffer, panel order, Pacing's category choice, FIRE Forecast assumptions and Goals. In Chrome, signed in with extension sync on, they travel between machines on their own. Brave doesn't sync extension data, so there the settings travel in a file instead.

**If the extension folder lives in a synced drive** (Google Drive, Dropbox, …) and is loaded unpacked from the same path on each computer, use **Settings → Save to the extension folder**. This writes `settings.json` next to `manifest.json`, and the drive carries it across. Each computer imports it the next time the extension starts there, which is the reload you already do after an update. A file is imported only once, so local changes made afterwards stay put until a newer file arrives. Save from one computer only, since the newest file replaces what the others have. **Read it now** imports without restarting the extension.

**Otherwise**, use **Download settings file** on one computer and **Load settings file…** on the next. The API token stays in `chrome.storage.local` and is only included in either file if you tick the box.

> [!IMPORTANT]
> `settings.json` holds your goals and assumptions, and your API token if you ticked that box. It's listed in `.gitignore` so it doesn't end up in a public repository.

## Privacy

- The extension has no server, analytics or tracking. Your budget data stays in your browser.
- Network requests go to `liquidbudget.com` (the app's own data and the Developer API). The popup also loads the Barlow Semi Condensed font from Google Fonts.
- API responses are cached in `chrome.storage.local` with ETags to keep requests light. Feature settings are stored in `chrome.storage.sync`.
- Permissions: `storage`, plus host access to `https://*.liquidbudget.com/*`.

## How the numbers work

Amounts stay in Liquid Budget's scale-4 integers (`123400` = $12.34) until they're displayed.

- **Spending** means net bucket outflow: refunds net off, and bucketed transfers such as mortgage or loan payments count. Off-budget accounts are left out.
- **Available** follows the app's rules: assignments plus bucket activity, leaving out transfers between budget accounts and future-dated transactions. Balances roll forward each month, and a negative balance resets to $0 at the start of a new month.
- **Usual** (on Pacing) is the middle half (25th–75th percentile) of what you'd spent by the same day of the month over the last 6 months. It needs at least 3 months of history.
- **Quick assign goals** match the app's progress bars:
  - A fixed quick assign needs its amount each month.
  - A top-off or minimum needs its fill level minus the balance carried in.
  - A target needs what's left, spread over the months until its date.
- **FIRE Forecast / Retirement Horizon** project month by month in today's dollars. Each month, invested money grows at the real rate ((1 + return) ÷ (1 + inflation) − 1), and the month's saving is added: budget surplus, plus money saved outside the budget, plus loan payments once each loan is paid off. The target is a year of spending ÷ withdrawal rate (or your multiple), plus what it takes to clear the loans still in your spending, bridged to Social Security when an age and amount are set. Balances are the sum of each account's transactions dated up to today.
- **Goals:** "Your plan" runs each bucket forward month by month. A month gets the bucket's quick assign, or what's already assigned to that month if that's more ($0 records count as not assigned yet), plus scheduled transactions in the bucket. The quick assign works like this: a fixed amount; top-off and minimum refill to the amount; a target is spread over the months to its date; nothing while snoozed; an end amount stops it once the bucket holds that much. Whatever of this month's quick assign isn't assigned yet lands in the first projected month. Transfers between budget accounts don't move bucket money, so scheduled transfers aren't added. "Last 12 months" is the average month-over-month change over the last 12 complete months, including archived buckets still in the goal. "Needed per month" counts from next month through the target month, net of scheduled transactions.

## Development

The extension is plain JavaScript with no build step and no dependencies.

```text
manifest.json        MV3 manifest
background.js        Service worker: Developer API calls, ETag cache, settings.json import
lib/                 Pure math, shared by the content scripts and the tests
  forecast-math.js     Dates, bucket activity, Available
  pacing-math.js       Pacing page, usual range, Days of Buffer
  quickassign-math.js  Quick assign suggestions and monthly funding
  cashflow-math.js     Cash Flow Sankey data
  cash-math.js         Cash through next payday
  fire-math.js         FIRE Forecast, Retirement Horizon and Goals (shared model)
  themes.js            Beach and Sunset palettes
*-ui.js              Content scripts, one per feature (fire-ui.js: FIRE Forecast + Goals pages)
pacing.css           Styles for the widgets and the Pacing page
fire.css             Styles for the FIRE Forecast and Goals pages
popup.html           Toolbar popup (feature switches)
options.html/.js     Settings page (shared with the popup)
icons/               Extension icons
tests/               Node tests for lib/
docs/screenshots/    README screenshots (demo budget, made-up numbers)
```

Run the tests (Node 18 or newer):

```bash
node --test tests/*.test.js
```

The content scripts work on top of Liquid Budget's own markup. They add elements and data attributes rather than changing the app's React state. If the app's markup changes, a feature may quietly stop showing until it's updated.

### Packaging for the Chrome Web Store

Zip the folder contents (not the folder itself), leaving out tests and docs. Drop `key` from the manifest first, since the store assigns its own:

```bash
zip -r toolkit-for-liquid-budget.zip . -x 'tests/*' -x 'docs/*' -x '.git/*' -x '*.DS_Store' -x 'README.md' -x 'CHANGELOG.md' -x 'settings.json'
```

## Disclaimer

This is a personal project, provided as is. The projections (Pacing, quick assign suggestions, FIRE Forecast, Retirement Horizon and Goals) are estimates from your own budget data and the assumptions you set. They aren't financial advice.

## License

No license has been chosen yet.
