# Resume here — FxMyRide development workflow

## Rules that persist across runs

Work only on `feature/phase4-9-platform-completion` (draft PR #13). **Never merge to main or deploy.** No production databases, live messages, payments or refunds. Keep work lean: one agent, targeted reads, tests only after relevant changes, full suite at checkpoints. A setting or API alone is not an accepted feature.

## Resume procedure

1. Read this file, `docs/workflow-state.json` and `git status --short`.
2. Check the remote feature-branch head. Preserve newer remote work. Do not repeat source discovery or the 30-test original baseline.
3. Continue the first pending item; skip an externally blocked item and continue other independent work.
4. Implement API, permission checks, UI and meaningful regression tests together.
5. Record tests actually run and remaining acceptance limitations in the state file. Commit and push each tested batch to the feature branch; update draft PR #13 at milestones.
6. At interruption, preserve current files and next action. Only committed/pushed work survives loss of the local workspace. Check GitHub before assuming a local-only edit survived.

## Ordered batches

- A: Financial document download, correction and accounting-period controls; custom roles.
- B: Editorial autosave recovery, review responses/moderation and media lifecycle UI.
- C: Advanced Apartment Event property/template/recurrence/assignment/inventory controls and catalogue-to-estimate workflow.
- D: Credit-adjusted analytics and draft-only retry processing/automation controls.
- E: Provider/offsite readiness and adapters where credentials are not needed; clearly separate mocked validation from external acceptance.
- F: Browser workflow, responsive and accessibility acceptance; regression checks; final requirement reconciliation.

The detailed scope and security constraints remain in `docs/phase4-9-progress.md`. External credentials and release authorization are never inferred from this workflow. Do not mark phases complete while acceptance gaps remain.

## Git bridge in this environment

The workspace was imported from verified GitHub blobs and has a synthetic local root. Never push that root. Use GitHub tree/commit tools with the actual remote head as parent, then update only the feature branch with an expected-head lease. Compare the created tree to `git rev-parse HEAD^{tree}` before updating the branch. All new text files retain mode 100644; preserve other existing modes. The remote commit log is authoritative.
