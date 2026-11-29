# Fire-Fork Kitchen — Authenticated iPhone staging plan

**Status:** Staging deployed and verified on November 29, 2026; testing in progress on PR #6. No deployment to production `main`.

## Verified staging target

The separate public repository `Hyena123/Fire-Fork-kitchen-staging` exists. GitHub Pages uses GitHub Actions and the verified URL is `https://hyena123.github.io/Fire-Fork-kitchen-staging/`. The latest staging deployment succeeded at commit `59fc546ccd3ed238e0d7f4ce87406d950ca22460`.

The user enabled Pages through repository Settings after the GitHub Actions auto-enable attempt failed with insufficient permissions. The user also verified staging Google sign-in on an actual iPhone.

## Deployment files and privacy

The staging repository contains ONLY release-candidate runtime files from PR #6 (`index.html`, `recipe-scaling.js`, `meat-calculator-core.js`, `privacy.html`) and a Pages workflow. Do **not** upload cookbook contents, OAuth tokens, personal cooking records, private notes, or live test fixtures.

The candidate detects `/Fire-Fork-kitchen-staging/`, displays a **STAGING** watermark, and uses separate localStorage keys (`fireFork:staging-v2:` rather than `fireFork:v2:`). Note: separate project paths under github.io still share the same browser **origin**. Key separation prevents accidental collisions in our application logic, but does NOT provide a browser security boundary. The staging code must therefore be reviewed and controlled as carefully as production. For true origin isolation, use a distinct host and authorize that JavaScript origin in Google Cloud.

The existing Google OAuth client uses read-only Docs/Sheets scopes; same-origin GitHub project Pages should not require an additional JavaScript origin. Verify real login rather than assuming it works. Keep the private cookbook in Google, read only.

## iPhone UAT: authenticated account

1. Open the staging URL in mobile Safari, verify **STAGING** banner and no horizontal scroll.
2. Sign in with an account that can access the single cookbook (do not send login credentials to ChatGPT).
3. Start an authoritative chicken recipe: choose count and weight of each bird; verify recipe ingredient + step quantities, cook times, and temperatures.
4. Start Loaded Brisket Baked Potatoes: enter potatoes/people; confirm brisket, seasoning and topping amounts update while oven temperature and per-potato bake time stay original.
5. Start Lime & Ember Shrimp: enter diners, number per diner and size; verify count, salt, spices, oil, butter, lime and all matching steps.
6. Mark a step done, enter a synthetic temperature reading and note; refresh Safari. Confirm data persists and is account scoped.
7. Confirm JSON backup and recovery, ChatGPT handoff, and PDF cooking report contain adjusted cooking details; don't accidentally finish an active real cook during QA.
8. Verify original Google Doc is unchanged; open ordinary production site and confirm actual unfinished cooks are not modified by staging.
9. Report iPhone Safari version, URL, recipe selected, expected vs observed outcome. Never send tokens, private document contents or identity details in public GitHub issues.


## Executed QA and evidence — November 29, 2026

### Acceptance and execution plan

Risk tier: **normal enhancement with elevated privacy/authentication review** because the scaling input touches Google-sourced private recipes, local saved cooks, reports and handoff. Review perspectives: product acceptance, UX accessibility, developer regression, QA, AppSec, and release management. These are review responsibilities; no claim of independent agents. Tests are synthetic unless explicitly labeled real iPhone.

| Check | Evidence and result | Status |
|---|---|---|
| GitHub CI | Candidate checks and Meat calculator development checks at dev commit `edb8186d056d6a7ccd21dba9fb99897f0d8cf0dc` | **PASS** |
| Staging deployment | GitHub Actions at staging commit `59fc546ccd3ed238e0d7f4ce87406d950ca22460`; live site HTTP 200, STAGING title and sign-in screen | **PASS** |
| Real iPhone Google sign-in | User reported Google sign-in and cookbook working on staging | **PASS (user UAT)** |
| Real iPhone potato scaling | User screenshot showed 6 potatoes, 1.5–2 lb brisket, 2 Tbls oil, 1.5 cups cheddar, 1 cup stock | **PASS (user UAT)** |
| Real iPhone renamed accordion | User confirmed **View original recipe text** is visible | **PASS (user UAT)** |
| Chicken quantity flow | Isolated live-staging browser synthetic fixture: 3 birds at 5 lb each, seasoning scaled, original 375–400°F and 45–65 minutes unchanged | **PASS** |
| Potato quantity flow | Synthetic fixture: 6 potatoes, 1.5–2 lb brisket, stock and oil scaled in ingredients and steps | **PASS** |
| Shrimp quantity flow | Synthetic fixture: 4 people × 8 medium shrimp = 32; oil, butter, salt, lime and matching steps scaled; 145°F unchanged | **PASS** |
| Mobile viewport | Browser at 320 px: no horizontal overflow in the three scaling flows | **PASS (emulated viewport, not physical Android)** |
| Two cooks and progress | Browser synthetic fixture: two simultaneous cooks; checkbox `[0]` saved on first cook, second cook untouched | **PASS** |
| Refresh recovery | Synthetic fixture: scaled count, checked step, notes, one actual temperature reading and two cooks preserved after a new page navigation | **PASS** |
| JSON backup recovery | Synthetic backup restored both cooks, scaling plan, notes, checked step and actual temperature reading; malformed temperature rejected | **PASS** |
| PDF save cancellation | Browser synthetic: report included scaled ingredients; declining save confirmation kept both cooks; notes escaped in report | **PASS** |
| ChatGPT handoff | Earlier synthetic browser test included scaled ingredients and steps in copied handoff | **PASS (synthetic)** |
| HTML injection in notes | Synthetic `<img onerror=...>` was displayed as text rather than an executable element; PDF escaped it | **PASS (targeted check, not full pentest)** |
| Security static review | Read-only Docs/Sheets OAuth scopes; no detected persistent token storage or common hard-coded token signatures in inspected app; staging and production have distinct localStorage keys | **PASS (limited static review)** |
| Signed-out privacy | Live staging browser: sign-in required, no private recipe links or cookbook quantities in signed-out view | **PASS (unauthenticated UI, not direct Google API permission test)** |
| Responsive baseline | Live staging browser at 320, 375, 768 and 1280 px: no horizontal overflow; staging watermark and title visible | **PASS (browser viewport simulation)** |
| Privacy policy | Live staging privacy.html returned HTTP 200 and describes scaling and staging storage | **PASS** |
| Account-specific and unauthorized Google access | Google controls private Docs; second-user login/authorization and cross-account isolation not independently tested | **NOT RUN — real account needed** |
| Real iPhone saved-cook refresh and PDF save | Browser synthetic tests pass; physical iPhone-specific confirmation not obtained | **NOT RUN — optional targeted UAT** |
| All 34 indexed recipe edge cases | Earlier source-level audit covered 34 Docs and found unsupported scaling baselines; this run verified three representative recipe flows, not every recipe's final scaled output | **PARTIAL — release blocker for universal scaling claims** |

### Findings and constraints

- **No reproduced blocker in the tested three scaling flows.** Prior same-step oil/butter matching defect has a regression test and is fixed.
- **No private cookbook text or personal cooking notes were committed** as test fixtures. Browser tests used isolated synthetic recipes.
- **Same-origin caution:** GitHub Pages production and staging share `hyena123.github.io`; separate storage keys are an application convention, not a browser isolation boundary. Keep staging source trusted.
- **Review gate:** Maintain PR #6 as a draft; obtain explicit user approval before merging or publishing production. Avoid claiming all recipe variants scale correctly until expanded exception review and authorization-path UAT are complete.


### Expanded six-recipe edge-case audit — November 29, 2026

The following cases were compared with their current authoritative Google Docs and the development scaling engine. These are code-level comparisons, **not** independent physical cooking tests.

| Recipe | Observed | Assessment |
|---|---|---|
| Alton Brown wings and drums | 2.16 lb baseline; at 3.24 lb, six ingredient quantities adjusted, original doneness guidance retained | PASS for measured seasoning values; batch-capacity review remains |
| Thanksgiving whole turkey | At 2 × 14 lb, nine measurable ingredients adjusted; cooker capacity warning appears | PARTIAL: verify per-bird brining, equipment capacity and whole-turkey handling before recommending multiple birds |
| Oven-braised brisket chili | 2–2.5 lb baseline; scaled ingredient values, but fixed 15 oz retail can size now remains unchanged with manual package-count warning | PARTIAL: recipe contains repeated stock and tomato amounts that the engine cannot always match confidently to steps; no silent accuracy claim |
| City BBQ sliced brisket | 11.54 lb baseline; at 17.31 lb, five measurable ingredients adjusted including 36.6 g → 54.9 g salt | PASS for measured ingredients; cook time is non-linear |
| Lime & Ember tilapia | 3 fillets, 5–7 oz each; weight-based scaling adjusts measured ingredients but does not scale 1 lime | PARTIAL: fillet count/size and whole lime need recipe-specific handling |
| Pork shoulder steaks | 3–4 lb baseline; 6 lb test converts per-pound salt to 3 tsp Morton or 4.5 tsp Diamond Crystal | PASS for calculated seasoning; thickness and batches require user judgment |

**New regression and fix:** Never convert a retail `15 oz can` into a fabricated larger can when scaling chili. Leave the standard package size unchanged, warn about the number of packages, and preserve the same `15 oz` reference in cooking steps. Candidate CI passed at commit `470fcf80058bb85ea3d341b5b9b794c0027830ae`; staging deployment initiated at `6bee0d997ad90c99f4cc4b3333fd8cb8c1286056`. The unresolved stock/tomato step ambiguity is a blocker to universal accuracy claims.


### Targeted live-staging PDF print test — November 29, 2026

Executed an isolated browser test against the deployed staging application using a synthetic Loaded Brisket Baked Potatoes cook with 6 potatoes, one completed step, an actual 165°F meat / 350°F oven reading, and a synthetic note. The test intercepted `window.print()` to capture the exact generated print-report HTML before the browser print dialog; it did **not** download or visually inspect an iPhone-generated PDF.

**PASS (9/9 content assertions):** 6 potatoes, 1.5–2 lb brisket, 2 Tbls olive oil, scaled cooking-step quantities, unchanged 75-minute bake, actual 165°F reading, 350°F oven reading, notes, and 1/2 completed-step count.

**PASS (cancellation):** when the save-success confirmation was declined, the cook remained active and its completed step, note and temperature history were still stored.

**Limitation:** Native iOS Save to Files/PDF output and pagination remain outside this browser-level test. User already confirmed the iPhone cancellation path; do not claim independent validation of their private PDF file.


### Chili and tilapia remediation — November 29, 2026

**Implemented on development branch:** Chili stock portions, reserved stock, tomato weights, standard 15 oz bean-can counts, and corresponding cooking-step quantities now scale consistently for the verified authoritative recipe. For a 3.75 lb brisket batch, the original 2–2½ lb baseline produces **3–3.75 cups initial stock**, **0.75–0.94 cup reserved stock**, **2.25–2.81 cups crushed tomatoes (540–675 g)** and **3–4 standard 15 oz bean cans**. The original 15 oz retail package size remains unchanged. Serving instruction no longer promises exactly 7 bowls after scaling; a caution explains rounded whole-can counts. Cooking temperatures and per-batch time guidance are preserved.

**Implemented on development branch:** Lime & Ember Tilapia now asks for **fillet count** and **average ounces per fillet** instead of a single total meat weight. The derived fillet line reflects actual count and size; coating quantities adjust with total estimated fish weight. Whole lime remains one lime with a warning to adjust juice to taste. Original 425°F conventional / 415°F convection settings, 10–12 minute reference and 145°F target are unchanged. This is a recipe-specific workflow; other meat recipes retain their existing scaling inputs.

**Validation:** New regression tests for chili ingredient/step agreement and tilapia count/size. Both candidate and meat-calculator GitHub CI workflows passed on commit `7365264dbfe532d4bf558ee0e6bec09005ea5fea`. Staging deployment **passed** at `b2db756daa3913b2b47363bcd2606ea164c39d39`. Live staging browser verified tilapia controls, 5 fillets × 7 oz, 5.83 Tbls mayonnaise, one unchanged lime, original 425°F / 10–12 minute / 145°F targets, saved scaling plan, and no horizontal overflow at 320 px. Chili authoritative Google Doc comparison and development regression passed; the full chili workflow was not separately browser-clicked in this run. Existing saved cook snapshots and storage keys unchanged. Authoritative Google Docs were read only and not edited.

## Release decision

PR #6 remains **draft** until automated and authenticated UAT pass, unsafe quantity conversions are resolved or gated, and user explicitly authorizes the separate production merge. Production source remains `main`.
