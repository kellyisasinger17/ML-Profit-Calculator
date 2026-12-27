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

The calculator uses one business contribution margin per option, with no separate growth markup, reserve or automatic designer commission.

| Setting | Default | Allowed range |
| --- | ---: | ---: |
| Standard Business Margin | 35% | 25–75% |
| Preferred Business Margin | 45% | 25–75%, at least Standard |
| Sales Tax Rate | 8.875% | 0–100% |
| Other Direct Costs | $0.00 | Nonnegative USD |

Both margins are independently adjustable. Percentages accept up to three decimal places. Designer compensation is a manually entered fixed direct commission cost and stays identical across pricing options. Other direct costs cover commission-specific expenses such as shipping, appraisals, outsourced services and job-specific payroll costs.

For each option:

1. Total production cost = materials + manufacturing + other direct costs.
2. Total cost basis = total production cost + designer compensation.
3. Pre-tax selling price = total cost basis / (1 − target business margin), rounded **up** to the next cent.
4. Maison Lançon business contribution = rounded pre-tax selling price − production cost − designer compensation.
5. Actual business contribution margin = business contribution / pre-tax selling price × 100.
6. Margin before designer compensation = (pre-tax selling price − production cost) / pre-tax selling price × 100.
7. Total markup on cost basis = business contribution / total cost basis × 100.
8. Sales tax = rounded pre-tax selling price × tax rate, rounded separately half-up to cents.
9. Customer pays = rounded pre-tax selling price + rounded sales tax.

Production cost recovery + designer compensation + Maison Lançon business contribution reconcile exactly to pre-tax revenue. Sales tax is excluded. Allocation percentages use the largest remainder method to total exactly 100.00% when displayed to two decimal places. Dollar allocations remain unchanged. Zero-denominator percentages display a dash.

Business contribution belongs to Maison Lançon and supports operating expenses, inventory acquisition, marketing, insurance, administrative responsibilities, warranty obligations and long-term growth. General operating expenses and applicable taxes have not been deducted; this is **not final net profit**. Margin uses selling price as its denominator; markup uses total cost basis.

Money is parsed directly to integer cents. BigInt rational arithmetic calculates selling prices and tax; percentages are parsed to integer thousandths of a percent. Blank monetary inputs count as zero. Blank or malformed percentages show validation feedback without producing invalid results. Negative, malformed and overprecise inputs are rejected. Each monetary input and resulting customer total is capped at $10,000,000,000.00. No currency conversion is performed.

All outputs recalculate on input. Invalid entries clear outputs and disable quotes, exports and printing. Reset and page entry restore zero monetary inputs, 35% Standard margin, 45% Preferred margin and 8.875% tax.

## Acceptance figures

For $545 materials, $1,220 manufacturing, $0 other direct costs and $1,500 fixed designer compensation, total production cost is **$1,765.00** and total cost basis is **$3,265.00**.

| Metric | Standard · 35% | Preferred · 45% |
| --- | ---: | ---: |
| Pre-tax selling price | $5,023.08 | $5,936.37 |
| Production cost recovery | $1,765.00 | $1,765.00 |
| Designer compensation | $1,500.00 | $1,500.00 |
| Maison Lançon business contribution | $1,758.08 | $2,671.37 |
| Actual contribution margin | 35.00% | 45.00% |
| Sales tax · 8.875% | $445.80 | $526.85 |
| Customer pays | $5,468.88 | $6,463.22 |

Preferred pricing adds **$913.29** in business contribution and **$0.00** in designer compensation.

## Quotes, exports and privacy

Client quote copy buttons preserve Maison Lançon branding and include only client name, commission description, pre-tax price, sales tax and Total Amount Due. They exclude internal costs, compensation, allocations, contribution, margins, markups and option names. Successful actions display confirmation; clipboard failures are explained.

The internal CSV includes all direct costs, fixed designer compensation, total cost basis, tax rate and both options’ target margins, pre-tax selling prices, business contribution, actual contribution margin, margin before designer compensation, markup, sales tax and customer totals. It also includes customer, designer and business contribution differences. User-supplied text is quoted and spreadsheet formula prefixes are neutralized. Print includes current commission details, both options, comparison and three-part revenue allocations. Printed breakdowns are internal; review print preview before sharing.

No client or financial input is stored in local/session storage, a database, URLs or a remote service. Form state resets on page entry, including refresh/history restoration. Copying, downloading and printing are explicit local actions; resulting clipboard content, files and printouts remain outside the app until you remove them. No information is sent by calculator scripts.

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

Wide screens show the cost sidebar and two price cards alongside one another. Below 1200px, inputs move above full-width results. At 760px and below, inputs, cards and actions form a single column; the comparison table presents each metric with labeled Minimum/Preferred values. Narrow phones receive stacked card metrics, while touch controls are at least 44–48px and input text stays above the iOS zoom threshold. Large customer totals use smaller type to fit narrow cards. Print styles remain independent of screen breakpoints.

## Verification

There is no build or npm command. Optional developer checks use only Node's built-in tools:

```sh
node --check calculator.js
node --test tests/*.test.cjs
```

All 16 automated tests pass. Financial tests cover the supplied commission, 480 combinations of monetary inputs, margins and tax rates (960 pricing options), exact revenue reconciliation, fixed compensation, upward price rounding, separately rounded tax, zero inputs, percentage bounds and ordering, invalid inputs, client quote confidentiality, CSV figures/escaping and displayed allocation percentage totals. The dependency-free DOM/event harness checks initialization, recalculation, invalid states, quote buttons, CSV creation, print invocation, reset confirmation/cancellation, restored defaults, page-entry clearing and local asset references.

Headless Chrome checks passed at 1440, 1024, 760, 390 and 320 CSS pixels: no page or pricing-card content overflow, cards side by side above 760px and stacked at or below 760px. Desktop and mobile screenshots were visually reviewed with the acceptance commission. Native clipboard permissions and the native print dialog were not exercised; local action handlers are covered by the event harness. Netlify configuration and authentication remain unchanged; no production deployment has been performed.
