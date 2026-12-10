# ML-Pricing-Studio · Maison Lançon

Private commission pricing for two authorized team members, using a shared password. Production destination: https://ml-pricing-studio.netlify.app. React, Vite, TypeScript, Lucide, Netlify Functions and an Edge Function. No database, Supabase, registration, email login, password recovery, tracking or saved calculations. The external Supabase project has not been changed.

## Initial setup

Use Node 22.12 or later within Node 22 (`nvm use`) and npm.

```sh
npm ci
npm run auth:setup
npm run dev
```

The interactive setup prompts twice without echoing the password. Choose a unique password of at least 16 characters (prefer a password manager's long random password), shared securely with only the two authorized team members. The script creates `.env` with owner-only permissions and exclusive creation; it refuses to overwrite an existing file. It derives a salted scrypt hash (`N=32768`, `r=8`, `p=3`, 64-byte output), and generates an independent 256-bit random session signing secret. Passwords and secrets are never printed. `.env` is ignored by Git. `.env.example` documents the server-only names without containing credentials.

Netlify Dev reads `.env`, starts Vite behind its local edge/functions proxy, and serves http://localhost:8888. Use **localhost** for local development: browsers generally permit Secure cookies on localhost; if yours does not, configure trusted local HTTPS in Netlify Dev. Never weaken the production cookie flags. Use the Netlify proxy URL, not Vite's direct port; Vite alone does not enforce access control and must never be exposed or used as the deployed server. Netlify Dev may download its local edge runtime on first use. Local emulation does not enforce platform rate limits.

## Production configuration and deployment

1. In the existing **ML-Pricing-Studio** Netlify project's Environment Variables UI, securely enter `STUDIO_PASSWORD_HASH` and `STUDIO_SESSION_SECRET` from the local `.env` file. Enter the values **without the enclosing shell quotes**. When scopes are selectable, include **Functions** (also used by Edge Functions); Build scope is unnecessary. Never prefix them with `VITE_`, put them in `netlify.toml`, or commit them.
2. Configure both variables for each context you permit to serve the app: production, deploy previews and branch deploys. Missing or malformed settings fail closed with 503 for protected resources. Use separate credentials for previews if other people can deploy them.
3. Remove the obsolete `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` variables from Netlify. No external Supabase change is needed.
4. Connect/push this repository and deploy with `npm run build`, publish directory `dist`. `netlify.toml` pins Node 22, configures Functions, login routing, SPA routing and security headers. The catch-all Edge Function is declared by its `config.path = '/*'` export and must appear in the deployed edge manifest. Do not deploy `dist` to a static-only host or omit the functions.
5. Inspect deploy post-processing logs for the **login function's rate-limit rule**: five requests per 180 seconds, aggregated by IP and domain. Netlify can silently omit an invalid rule without failing deployment; do not use the app in production until the rule is confirmed and tested.
6. Test the checklist below on the production URL **and** branch, preview and immutable deploy URLs. Custom domain aliases run the same gate. Cookies are host-only, so each hostname needs its own sign-in.
7. Remove/disable historical deployments containing the previous unprotected build, stale password hashes or old session secrets. A new deploy cannot retroactively secure older immutable deploy URLs. Disable public source repository access if proprietary source must also be private.

[Netlify environment scope and redeployment requirements](https://docs.netlify.com/build/edge-functions/environment-variables/). Changes to edge environment variables take effect on a new deploy.

## Netlify build settings and missing package.json troubleshooting

This is a React/Vite/TypeScript application in the repository root, not a subdirectory or a static-only application. Configure the existing Netlify project as follows:

| Setting | Value |
| --- | --- |
| Connected repository | `kellyisasinger17/ML-Profit-Calculator` |
| Production branch | `main` |
| Base directory | Repository root (leave UI field blank; configuration uses `.`) |
| Package directory | Leave blank |
| Build command | `npm run build` |
| Publish directory | `dist` |
| Functions directory | `netlify/functions` |
| Node version | `22` (22.12+; `.nvmrc` and `netlify.toml` agree) |

The application entry point is `index.html` → `src/main.tsx` → `src/App.tsx`. The repository layout is:

```text
./
├── package.json
├── package-lock.json
├── netlify.toml
├── .nvmrc
├── index.html
├── vite.config.ts
├── tsconfig.json
├── src/                       # Calculator, React entry and financial tests
├── public/                    # Public login, styles and local fonts
├── netlify/
│   ├── functions/login.ts     # Server-side password verification
│   └── edge-functions/access.ts # Catch-all route and asset access control
├── server/                    # Password/session utilities and auth tests
└── scripts/                   # Secure setup, bundle scan and HTTP smoke check
```

`ENOENT /opt/build/repo/package.json` occurs before the build script runs: the deployed checkout/directory does not contain the application manifest. The initial repository commit `6e05407` contained only `.gitattributes`. The app commit `28216bb` added the root manifest, lockfile, configuration and application, and was verified on GitHub `main` during this fix. These files are tracked and are not ignored. The supplied error alone does not identify which deploy commit or connected repository Netlify used.

In Netlify, verify the connected repository and production branch above, clear any incorrect base/package-directory override, and deploy the latest `main` commit rather than retrying the initial empty commit. Compare the deploy log's checkout SHA with GitHub. If an old checkout/cache is still used, choose **Clear cache and deploy site** for the latest branch. The existing password hash and session secret must remain set with Functions scope. No calculator or authentication code needs to be removed to fix a missing manifest.

Deployment repair verification passed under Node 22.24.0: `npm ci`, `npm run build`, lint, type checking, all 37 unit tests, `netlify build --offline` (including login Function and access Edge Function bundling), and the Netlify Dev HTTP authentication smoke test. The generated frontend JavaScript filename was unchanged, confirming that this configuration repair did not change the calculator bundle. No production redeploy was performed.

Reproduce the build from the repository root with `npm ci && npm run build`. Vite generates `dist`; Netlify separately bundles `netlify/functions/login.ts` and the catch-all Edge Function, so upload/deploy this repository through Netlify rather than publishing `dist` alone. `npm run preview` previews only the static Vite output on loopback; use `npm run dev` for full authentication through Netlify Dev. Never use the static preview as a production/authentication server.

## Security architecture

- `/login` and `/login.html` serve a standalone branded password form. Its exact public asset allowlist includes only login JavaScript, shared visual styles, the two fonts and robots.txt. No calculator code is imported by the login page.
- `POST /api/auth/login` is a Node Netlify Function. It enforces same-origin JSON requests, caps the body size, checks scrypt with a constant-time comparison, and never logs submitted passwords or secrets. Incorrect passwords return 401. Missing configuration fails closed.
- Netlify's distributed, code-based rate limiter protects the public login path, counting successful and failed requests. This uses platform infrastructure, not ephemeral process counters or a paid external service. The function has one custom path; the default `/.netlify/functions/login` URL is not a second public login endpoint.
- A successful login sets `__Host-studio_session`: HMAC-SHA-256 signed, HttpOnly, Secure, SameSite=Strict, Path=/, no Domain, seven-day Max-Age. The signed payload carries issuance/expiry times, a random nonce and a SHA-256 fingerprint of the password hash. The shared secret and password hash stay server-side.
- `netlify/edge-functions/access.ts` matches **all paths**, verifies signatures and expiry before serving calculator HTML, `/assets/*`, direct application paths, internal APIs or future non-public endpoints. There is no public `/assets/*` exception. Unknown assets and internal paths remain gated. The function fails closed on errors. Future endpoints still need method/input/authorization checks within their handler.
- `GET /api/auth/session` checks the cookie server-side. React checks it on load, focus and every minute to clear its in-memory state if access expires. React state or browser storage never proves authentication.
- `POST /api/auth/logout` enforces same origin and clears the cookie. Signing out or refreshing discards calculator state. Signed cookies are stateless: clearing the browser cookie does not revoke an independently stolen copy; rotate the signing secret to invalidate all copies.
- Protected responses carry private/no-store directives for browser, CDN and Netlify CDN caches. All responses discourage indexing. Noindex is not an access control. Authenticated users can still copy code/data while authorized, and exports/clipboard data remain outside the app after logout.

### Free-plan limitations

[Netlify code-based rate limits](https://docs.netlify.com/manage/security/secure-access-to-sites/rate-limiting/) are available on all plans; Free supports two rules, and this app uses one. Enforcement can lag by up to ten seconds. Free aggregation is per domain and IP, so distributed attackers or different deployment hostnames do not share one global failure counter. This is a real platform throttle, not an exact global five-attempt lockout. Long random passwords are essential. A strict cross-IP/global lockout would require additional supported infrastructure or a different plan; none is silently added here.

Edge and Function usage consumes your Netlify plan allocation, including requests for protected assets. Free quotas may pause the site; review your project's current limits and billing settings. No paid password-protection feature or new paid service is required by this implementation. Local tests cannot establish your account's live rule activation, quota or edge deployment behavior: verify the deployed rule before production use.

## Changing the password and invalidating sessions

1. Move the existing `.env` to a secure location outside the repository, or remove it once its values are safely managed. The generator intentionally refuses overwrite.
2. Run `npm run auth:setup` and securely enter a new shared password. This also generates a new session secret.
3. Update **both** server variables in Netlify for all applicable contexts and redeploy. A changed password hash fingerprint invalidates previous sessions; changing the secret independently also invalidates all sessions.
4. Retire old immutable/preview deployments, which otherwise retain their deployed environment snapshots, and verify old cookies are rejected on current deployments.
5. Share the new password through your trusted password manager. No application recovery or account management endpoint exists.

For secret-only emergency rotation, generate a new 32-byte random hex value locally with Node's `crypto.randomBytes(32)`, transfer it directly to Netlify without committing it, update `STUDIO_SESSION_SECRET`, and redeploy. You can also rerun the setup with the existing password; a fresh salt and secret still invalidate sessions.

## Calculator and exports

The calculator defaults to a **55% Maison Lançon / 45% Brody gross profit distribution**, independently of the **45% low-end / 55% high-end target gross margins**. Changing Maison Lançon’s share automatically updates Brody’s complementary read-only share; the two always total 100%. Profit shares apply to gross profit, not revenue.

Production cost = materials + manufacturing + other direct costs. Brody’s desired earnings are a minimum income target, never a production expense. For each tier:

1. Standard pre-tax price = production cost / (1 − target gross margin), rounded half-up to cents.
2. When **Enforce Brody’s Minimum Desired Earnings** is enabled (the default), the minimum price = production cost + ceil-to-cents(desired earnings / Brody’s profit share). Final pre-tax price is the greater of this floor and the standard price. When disabled, only the standard margin-based price applies.
3. Gross profit = final pre-tax price − production cost.
4. Brody’s compensation = gross profit × Brody’s profit share, rounded half-up to cents.
5. Maison Lançon retained profit = gross profit − rounded Brody compensation. This remaining amount reconciles exactly to revenue with production costs and Brody compensation; it is before general overhead and income taxes.
6. Actual gross margin = gross profit / final pre-tax price. Maison Lançon retained margin = retained profit / final pre-tax price. Both show a dash when revenue is zero.
7. Sales tax = rounded pre-tax price × tax rate, rounded half-up to cents. Client total = rounded pre-tax price + rounded tax. Tax is excluded from both profit calculations and visualizations.

Monetary values use integer cents, percentage inputs use hundredths of a percentage point, and BigInt rational arithmetic handles rounding and price floors. The conservative upward price rounding ensures Brody receives at least the target after rounding. Brody’s share must exceed zero when enforcing positive desired earnings. A zero share is permitted when enforcement is off or desired earnings are zero. Negative monetary values, invalid shares/margins and oversized prices are rejected.

Cards identify earnings shortfalls when enforcement is off and explain any price-floor adjustment. When the floor makes both tier prices equal, the UI explains the equality rather than inventing a price difference. Revenue bars show production costs and both profit distributions; separate gross-profit bars show only the two profit distributions. Tiny commissions can show a cent-rounding difference from the nominal share percentages.

For the sample with $3,650 production costs, $1,706.38 desired earnings, 55/45 profit shares, 45%/55% target margins and 8.8% tax:

| Enforcement | Tier | Pre-tax price | Gross profit | Maison Lançon retained profit | Brody compensation | Sales tax | Client total |
| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Disabled | Low | $6,636.36 | $2,986.36 | $1,642.50 | $1,343.86 | $584.00 | $7,220.36 |
| Disabled | High | $8,111.11 | $4,461.11 | $2,453.61 | $2,007.50 | $713.78 | $8,824.89 |
| Enabled | Low | $7,441.96 | $3,791.96 | $2,085.58 | $1,706.38 | $654.89 | $8,096.85 |
| Enabled | High | $8,111.11 | $4,461.11 | $2,453.61 | $2,007.50 | $713.78 | $8,824.89 |

Internal CSV exports have one commission row with separate columns for both tiers’ target/actual gross margins, gross profits, retained profits/margins, compensation, differences from desired earnings, pre-tax prices, tax and totals. The shared fields include production costs, desired earnings, enforcement status and both profit shares. Copied internal summaries contain the same financial comparison and enforcement status. User-entered CSV text is quoted and formula prefixes neutralized; computed negative target differences remain numeric.

Client-facing quotes include only the commission description, pre-tax price, sales tax and final total, plus Maison Lançon branding/tagline. They omit client names, costs, profit splits, margins, compensation, desired earnings, enforcement status and internal tier names. All calculator data, exports and quotes are generated locally in temporary application state.

## Verification

```sh
npm run lint
npm run typecheck
npm test
npm run build
npm run test:platform
```

Unit tests cover correct/incorrect passwords, cookies and flags, signature tampering, expiry, password/secret rotation, direct calculator and asset access, missing configuration, origin checks, logout, session refresh, declared platform rate-limit configuration, malformed requests, and the revised profit-distribution, minimum-earnings, rounding, reconciliation and confidential quote/CSV tests. The build scans `dist` for server variable names, hash formats and obsolete Supabase configuration; never publish server folders as static assets.

`test:platform` starts Netlify Dev with temporary random test-only credentials, checks HTTP routing through its real local edge/function emulators, and stops it. It uses localhost:8888 and requires that port to be free. It creates and removes a temporary ignored `.env` using exclusive creation, and refuses to run if an owner `.env` already exists; temporarily move your owner `.env` to a secure location first. It does not change your configured shared password or Netlify project. Platform rate limiting must be tested after deployment.

Pricing revision verification completed under Node 22: lint, type checking, all 51 unit tests, production build and frontend secret scan passed. The Netlify Dev HTTP smoke test previously passed for the unchanged authentication implementation. Temporary smoke-test credentials were removed. No production deployment, live rate-limit test or desktop/mobile browser check was performed.

### Required deployed acceptance checks

- Open `/calculator`, `/index.html`, a real `/assets/*.js` URL and `/.netlify/functions/login` in a fresh browser: no protected content should be returned. Repeat on each alternative deployment URL. Try modified local/session storage; it grants no access.
- Enter the wrong password, then the correct password; verify error/loading states, show/hide, redirect, seven-day cookie flags and refresh persistence. Check desktop and mobile layout and clipboard/CSV actions.
- Tamper with or expire the session cookie: expect denied access. Sign out: the cookie must clear and refresh/direct assets must be denied. Rotate credentials and redeploy: an old cookie must fail.
- Repeatedly submit incorrect passwords from the same IP/domain. After the documented enforcement delay, expect HTTP 429. Confirm the rule in post-processing logs rather than relying solely on a short burst test. Do not call this check passed solely from unit/local tests.
- Inspect frontend build files for secrets; verify CDN/browser responses remain no-store. Recheck the sample commission and exports.

A Netlify production deploy and a connected browser are required to complete platform enforcement and visual acceptance checks. Those must be reported separately from local/unit verification.

### Local tooling note

Netlify CLI is pinned to 26.2.0, which passed the local HTTP integration checks. Current 27.x releases tested here raised an upstream error on SPA rewrites without Content-Type headers. The pinned CLI has 26 transitive development-only audit findings (2 low, 12 moderate, 12 high); production dependencies have zero audit findings. A patched tar override is applied. These CLI packages are not shipped to the browser or deployed function handlers. Do not expose Netlify Dev publicly. Update the pin after the routing regression and upstream advisories are resolved, then rerun the HTTP smoke checks.
