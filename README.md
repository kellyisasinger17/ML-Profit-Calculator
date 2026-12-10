# Maison Lançon | Pricing Studio

A standalone custom fine jewelry pricing calculator built with HTML, CSS and vanilla JavaScript. No npm dependencies, build step, package.json, authentication, environment variables, database, analytics or external API calls. All calculations and exports run in the browser. All interface text uses Cormorant Garamond through the supplied Google Fonts stylesheet. Google receives standard font-request metadata; no calculator values are sent.

## Open locally

Open `index.html` directly in a modern browser, or serve this folder with any static server. For example, if Python is available:

```sh
python3 -m http.server 8080 --bind 127.0.0.1
```

Then visit http://localhost:8080. Modern browsers with BigInt support are required. Clipboard copying works best on HTTPS or localhost; a local copy fallback is included. Print uses the browser's print dialog and a dedicated internal financial layout.

## Netlify deployment — no build

Connect the repository to the existing **ML-Pricing-Studio** project and deploy its latest source, or upload the static project folder through Netlify's manual deploy workflow.

| Setting | Value |
| --- | --- |
| Production URL | https://ml-pricing-studio.netlify.app |
| Base directory | Repository root; leave blank |
| Package directory | Leave blank |
| Build command | **Blank — remove the old `npm run build` setting** |
| Publish directory | `.` |
| Functions / Edge Functions | None |
| Environment variables | None required |

`netlify.toml` explicitly sets an empty build command to override an old npm command and publishes the root. No dependency installation is needed. There is no `dist` folder. Do not deploy an old build, restore old authentication files, or select the former `dist` publish setting. Old Supabase and `STUDIO_*` environment variables are unused and may be removed in Netlify.

The previous production site had Netlify's separate native password protection enabled. If that hosting setting remains, it will still gate this static site. For the publicly accessible version requested here, change that site-level setting in Netlify after verifying your deployment; it is not controlled by these files. No hosting settings have been changed automatically.

Security headers restrict framing, MIME sniffing, referrers, device permissions, scripts and connections. Inline styles are allowed only for the variable-width CSS allocation bars. `robots.txt` and the noindex metadata discourage indexing; they provide **no password protection**. This version is public to anyone who knows or discovers its URL.

## Financial model

Fixed, read-only standards:

- Sales tax: **8.8%**.
- Target gross profit margins: **45% low-end**, **55% high-end**.
- Gross profit distribution: **40% designer**, **60% Maison Lançon**.

Production cost = manufacturing + materials + other direct costs. The designer's desired minimum is **not** a production expense.

For each option:

1. Standard pre-tax price = production cost / (1 − target gross margin), rounded **up** to the next cent to ensure the margin target is met.
2. Minimum pre-tax price = production cost + desired designer earnings / 0.40, rounded up to the next cent.
3. Final pre-tax price = the greater of the standard and minimum prices.
4. Gross profit = final pre-tax price − production cost.
5. Designer commission = gross profit × 0.40, rounded half-up to cents.
6. Maison Lançon retained profit = gross profit − rounded designer commission. Costs and both distributions reconcile exactly to pre-tax revenue.
7. Tax = final pre-tax price × 0.088, rounded half-up to cents. Customer total = rounded pre-tax price + rounded tax.

Actual gross margin is gross profit / pre-tax revenue. Maison Lançon retained margin is retained profit / pre-tax revenue. Zero-revenue margins display a dash. Sales tax is excluded from revenue, compensation, profit and allocation bars. Retained business profit is before general overhead and income taxes; it is not final net profit.

Inputs are parsed directly to integer cents and calculations use BigInt rational arithmetic. Blank monetary fields count as zero; negative, malformed and overprecise values are rejected. Grouped USD values and decimal input are supported. Each input and resulting customer total is capped at $10,000,000,000.00 to prevent impractical/unsafe output. No currency conversion is performed.

A subtle notice identifies prices raised by the designer earnings floor. If both options become equal because of that floor, the UI explains the equality without inventing a higher price.

## Acceptance figures

For $1,000 manufacturing, $2,650 materials, no other costs and a $1,000 designer minimum:

| Metric | Low-End | High-End |
| --- | ---: | ---: |
| Production cost | $3,650.00 | $3,650.00 |
| Pre-tax price | $6,636.37 | $8,111.12 |
| Gross profit | $2,986.37 | $4,461.12 |
| Designer commission | $1,194.55 | $1,784.45 |
| Maison Lançon profit | $1,791.82 | $2,676.67 |
| Sales tax | $584.00 | $713.78 |
| Customer pays | $7,220.37 | $8,824.90 |

At a $1,500 designer minimum, the low-end price becomes $7,400.00; gross profit $3,750.00; designer $1,500.00; Maison Lançon $2,250.00; tax $651.20; customer total $8,051.20. The high-end price remains $8,111.12.

## Quotes, exports and privacy

Copy buttons generate the exact client-facing format: branding, client, commission description, pre-tax price, tax, customer total and tagline. They exclude costs, profit shares, margins, designer compensation and internal tier names. Successful actions display confirmation; clipboard failures are explained.

The one-row internal CSV contains all input costs, the designer minimum, fixed shares, both tiers' standard/final prices, target/actual margins, gross profits, commissions, retained profits/margins, tax and totals, adjustments and tier differences. Tax occupies separate columns. User-supplied text is quoted and spreadsheet formula prefixes are neutralized. Print includes the current commission details, both price options, comparison and allocations, and excludes entry controls and action buttons. Review the browser's print preview before sharing; printed breakdowns are internal.

No client or financial input is stored in local/session storage, a database, URLs or a remote service. Form state is reset on page entry, including refresh/history restoration. Copying, downloading and printing are explicit local actions; resulting clipboard content, files and printouts remain outside the app until you remove them. No information is sent by calculator scripts.

## Files

```text
index.html
styles.css
calculator.js
netlify.toml
robots.txt
README.md
tests/
  calculator.test.cjs         # Financial and export acceptance tests
  actions.test.cjs            # DOM/event harness for local action checks
```

## Responsive layout

Wide screens show the cost sidebar and two price cards alongside one another. Below 1200px, inputs move above full-width results. At 760px and below, inputs, cards and actions form a single column; the comparison table presents each metric with labeled Low-End/High-End values. Narrow phones receive stacked card metrics, while touch controls are at least 44–48px and input text stays above the iOS zoom threshold. Large customer totals use smaller type to fit narrow cards. Print styles remain independent of screen breakpoints.

## Verification

There is no build or npm command. Optional developer checks use only Node's built-in tools:

```sh
node --check calculator.js
node --test tests/*.test.cjs
```

All 19 automated tests passed. Tests verify both supplied commissions, upward price rounding, compensation and revenue reconciliation, zero and decimal inputs, high minimum earnings, input validation, quote confidentiality, CSV accuracy and safe quoting. A dependency-free DOM/event harness checks initialization, real event bindings, recalculation, invalid states, both quote buttons, CSV creation, print invocation, reset confirmation/cancellation, refresh reset and local asset references.

Browser-control access timed out during implementation, so real desktop/mobile visual rendering, browser clipboard permissions and the native print dialog remain unverified. Before deployment, open `index.html`, try the two sample commissions, resize to a mobile width (cards stack vertically), copy both quotes, open the CSV, inspect print preview, cancel/confirm a reset, and refresh to verify clearing. This is distinct from the automated calculation and event-handler checks. No production deployment has been performed.
