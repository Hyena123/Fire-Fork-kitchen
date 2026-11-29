# UX End-to-End Impact Review — Reusable Card

**Purpose:** Prevent a control from passing isolated tests while failing the user's real job.

## Trigger
Use whenever an action changes data, quantities, status, schedule, navigation, selected account, or an in-progress workflow. Keep the review proportional to risk.

## Owner and UX review
1. State the user's job in one sentence: “When I [action], I expect [complete outcome].”
2. Map the full journey: entry point → change → every dependent view → save/refresh → export/handoff → exit/recovery.
3. Identify the **source of truth** and define whether the interaction changes authoritative data or a derived session-only view.
4. List dependent elements. For Fire-Fork scaling: meat weight, ingredient quantities, cooking-step quantities, time guidance, doneness targets, checkboxes, temperature history, notes, PDF, JSON backup, and ChatGPT handoff.
5. Distinguish values that scale linearly, depend on thickness/equipment/batches, or **must not** be recalculated. Never multiply duration because ingredient weight doubled.
6. Specify mobile + desktop, keyboard, screen reader, error/missing-data, and return-to-original states.

## Definition of ready (owner + designer + architect)
- An acceptance scenario measures **the whole journey**, not only a modal or function.
- Main view updates wherever users will consume the result; no back-and-forth is required.
- Ambiguous conversions disclose uncertainty instead of inventing quantities, time, or temperatures.
- Source recipes and data ownership boundaries remain intact.
- Controls are labeled for cooks, not internal developers.

## Test gate (QA)
- Validate a synthetic representative scenario through a real browser, not only string/code assertions.
- Check at least one variable-time case (brisket/whole roast), one batch case (burgers/wings), and missing-data case.
- Verify original and modified quantities, unchanged safety targets, stable step IDs, saved progress after refresh, backup recovery, PDF and handoff.
- Confirm no horizontal scrolling at 320 px and keyboard/touch operation.
- Record Pass/Fail/Blocked/Not-run separately; CI success alone is not release approval.

## Release gate
Use the project's existing PR, BP-05/BP-09/BP-07 records; do not create a parallel backlog. Obtain explicit authorization before merging to production. Verify the real published website and affected authenticated flows.

**Applied to:** Inline recipe scaling enhancement. The Google Doc remains authoritative, the derived cooking-session view changes, and original recipe timing remains a reference until supported guidance exists.
