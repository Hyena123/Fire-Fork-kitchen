# Fire-Fork Kitchen — Authenticated iPhone staging plan

**Status:** Preparation on PR #6. No deployment to `main` and no production Pages override.

## Required separate staging target

Create a **new public** GitHub repository named `Fire-Fork-kitchen-staging` under **Hyena123**, initialized with a README. Its intended Pages URL is `https://hyena123.github.io/Fire-Fork-kitchen-staging/`. A separate repository is necessary because one GitHub Pages site in the production repository cannot serve independent branch deployments simultaneously.

The GitHub connector available in this session can read and write existing repositories but cannot create a new repository or enable Pages. Those controls require the account owner in GitHub. Do not repurpose an unrelated repository.

## Deployment files and privacy

After the staging repository exists, copy ONLY release-candidate runtime files from PR #6 (`index.html`, `recipe-scaling.js`, `meat-calculator-core.js`, `privacy.html`) and an appropriate Pages workflow. Do **not** upload cookbook contents, OAuth tokens, personal cooking records, private notes, or live test fixtures.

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

## Release decision

PR #6 remains **draft** until automated and authenticated UAT pass, unsafe quantity conversions are resolved or gated, and user explicitly authorizes the separate production merge. Production source remains `main`.
