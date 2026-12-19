# Meallie submission readiness

19 December 2026. **Not ready for final submission yet.** The implementation passes the checks below, but the latest full browser persistence workflow, implementation commits and candidate evidence are outstanding. No commit, push, publication or deployment was performed.

The original [evaluation](PROJECT_EVALUATION.md) is preserved, with a resolution appendix. [README](../README.md#testing) contains reproducible commands, environment prerequisites and screenshots.

## Completed engineering work

- Menu publication/window edits and order creation share a business transaction guard. Placement validates availability and price under that guard; failed inserts roll back.
- New bills advance chronologically; exact-period retries replay the original bill, and late meals carry forward with original dates/prices. Monthly and weekly regressions pass.
- Payment forms retain a receipt UUID across failed retries. The API replays matching scoped keys, rejects mismatched reuse and permits separate identical receipts. Keyless legacy callers remain supported and must adopt keys for retry protection.
- Typed Mongoose item/menu/history/bill schemas, lifecycle enums and monetary validators replace Mixed. No destructive migration was made. A read-only compatibility audit found no invalid existing records.
- Successive order requests append exact proposals, decisions, actors, reasons and timestamps. Previously overwritten evidence cannot be recovered.
- Historical edit choices remain available; special variant names group correctly. Owner disputes show the original meal. Sensitive responses use private/no-store, with sanitized request-ID diagnostics.
- Order history supports stable cursor loading and server filters. Bill APIs offer optional cursors while preserving array responses. Test suites use unique guarded database namespaces.

Changed areas: server modules (common, identity, orders, finance, models and pagination), app/error middleware, read-only audit script; client API hooks, order hooks/history/forms, calendar utilities, payment/dispute components; focused unit/integration/browser tests and project documentation. No dependencies were added.

## Verification evidence

| Check | Result |
|---|---|
| Both frontend/backend lint commands | Passed |
| Frontend Vitest | 20 passed / 3 files |
| Backend unit/API Vitest | 21 passed / 4 files |
| Isolated Atlas integration | 10 passed / 3 files |
| Chrome UI suite | 4 passed, including original dispute evidence, expanded dropdowns and mobile layout |
| Production build | Passed; existing >500 kB chunk warning retained |
| Equivalent clean-directory installs | Both lockfiles installed with npm ci --offline; unit suites and frontend build passed without existing node_modules or private env |
| Read-only compatibility audit | 13 records, zero validation errors; financial collections were empty, so those schemas rely on unit/isolated integration coverage |
| Secret/ignore review | 118 candidate files reviewed; env, dependencies and build/browser artifacts excluded. No configured private values or private-key blocks in candidate text or the three existing commits |
| Latest complete Atlas browser workflow | **Unverified**: querySrv ETIMEOUT before setup; network-enabled rerun declined |
| Whitespace | git diff --check and candidate-file whitespace check passed |

The earlier full workflow passed before this correctness pass. It is not represented as a current full-browser pass. Three refreshed UI screenshots use intercepted synthetic API responses; the six earlier real-workflow screenshots retain their provenance.

## Remaining limits

Full ledger reads remain unbounded; menu/payment/dispute lists retain 200-record caps. Optional bill cursors are not yet used by the ledger UI. Query aggregation, route splitting, broader backend service extraction, cross-tab session synchronization, calendar navigation bounds and exhaustive accessibility/performance audits remain deferred. The existing bundle warning is nonblocking. Configuration names remain case sensitive; archiving a variant can still prevent an unchanged historical-menu edit. Future manual-order fulfilment policy is unchanged.

Index initialization is required when starting the updated server. Schema validation adds defense in depth; direct raw database writes still bypass application transactions and lifecycle rules. Payment retry keys last for the mounted form, not browser restarts. No refund, gateway or additional product scope was added.

## Human actions and recommended commits

1. Run the blocked workflow locally with Chrome, free ports 5174/3100 and Atlas access:

```powershell
$env:MEALLIE_CAPTURE_SCREENSHOTS='1'
npm.cmd --prefix client run test:e2e -- tests/e2e/workflow.spec.js
```

2. Review the code, pending changes, screenshots and the intended origin repository. The current repository tracks documentation only; the runnable source/lockfiles are still untracked. The verified clean directory was an equivalent copy of submission candidates, not a clone of committed HEAD. Complete 3–5 genuine CodeZero activities and independent understanding evidence. Do not replace Pending entries with invented claims.

3. Suggested local sequence (commands below have **not** been executed):

```powershell
git switch -c submission/meallie-p0
git add .gitignore client server
git diff --cached --check
git diff --cached --stat
git diff --cached
git commit -m "Implement Meallie P0 workflows and integrity safeguards"
git add README.md docs
git diff --cached --check
git diff --cached
git commit -m "Document verified architecture and submission readiness"
```

After personally supplying genuine CodeZero evidence, commit that README update separately. Use explicit paths; never force-add an ignored environment file.

4. Publish only after confirming the remote and repository visibility. Origin is already configured; no GitHub CLI was found locally. These commands publish the review branch to that existing remote:

```powershell
git remote -v
git push -u origin submission/meallie-p0
```

Open the branch on GitHub, review/merge it into the intended default branch and verify that a fresh clone of that branch installs and runs. In repository Settings → General → Danger Zone, make the intended assessment repository public if needed, after reviewing its history. Share its URL. Do not use force-push. If installing GitHub CLI later, the equivalent PR command is `gh pr create --head submission/meallie-p0 --title "Complete Meallie P0" --body "Implement P0 workflows, integrity regressions and verified documentation."`; public visibility can be set with `gh repo edit --visibility public --accept-visibility-change-consequences` only for the reviewed repository.

## Updated provisional rubric

| Criterion | Maximum | Awarded |
|---|---:|---:|
| Technical implementation | 25 | 24 |
| Code quality and maintainability | 20 | 17 |
| Problem-solving | 15 | 14 |
| AI tool usage | 15 | 0 — unverified |
| Functionality and testing | 10 | 9 |
| GitHub and documentation | 10 | 8 |
| Independent understanding | 5 | 0 — unverified |
| Total | 100 | **72** |

This is a reviewer estimate using the supplied rubric, not an official assessment score. Twenty marks depend on actual candidate evidence; no AI/interview marks are awarded. Remaining deductions reflect current Git state, the blocked latest browser workflow and documented maintainability/scale limits. The code is prepared for author review; final submission still requires the actions above.
