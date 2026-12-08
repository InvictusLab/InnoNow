# GitHub Actions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [x]`) syntax for tracking.

**Goal:** Make CI, release drafting, and deployment report the outcome of the intended checks or operation.

**Architecture:** Keep the existing workflows and action references. Correct the inputs, job conditions, and shell steps within those workflows.

**Tech Stack:** GitHub Actions, Bash, GitHub CLI, Playwright, Docker Compose.

**Spec:** [GitHub Actions 修复与优化设计](../specs/2026-12-08-github-actions-design.md)

## Global Constraints

- Preserve existing required check names, four Playwright shards, and the 90% backend coverage threshold.
- Keep production deployment manually triggered and reuse the self-hosted runner and current configuration keys.
- Verify locally. Repository settings and remote operations require separate authorization.

## Review Focus

- A failed path filter or unexpected test skip fails the required Playwright check.
- A manual Playwright run bypasses path filtering and does not cancel automated CI.
- Cleanup still runs after failed HTTP checks and test commands.
- A release retry handles a matching record, an existing tag, and a conflicting target.
- A non-default branch or tag cannot start the deployment job.

### 1. CI checks

- [x] In `playwright.yml`, correct path inputs and scope `pull-requests: read` to `changes`. Skip filter setup for manual runs. Require the filter to succeed before accepting an intentional test skip.
- [x] In `playwright.yml`, `test-backend.yml`, `test-docker-compose.yml`, `zizmor.yml`, and `pre-commit.yml`, group automated runs by event and ref. Give manual runs and path-filtered Playwright pushes their own groups.
- [x] In `test-docker-compose.yml`, build only `backend`, check HTTP failures and the health endpoint body, and clean up after failures. Apply failure cleanup to `test-backend.yml` and `playwright.yml` as well.
- [x] Run the gate against success, failure, cancellation, and skip scenarios. Check `uses` references against the lockfile.

### 2. Release workflows

- [x] In `prepare-release.yml`, limit preparation to the default branch. In `create-draft-release.yml`, require a labeled PR merged into the default branch, verify the merge commit is on that branch, and use its notes and SHA for the draft.
- [x] Check existing release and tag targets before creation. Use local stubs for the GitHub CLI to verify first creation, retry, conflict, and API failure.
- [x] Keep the existing GitHub context debug steps as requested.

### 3. Production deployment

- [x] In `deploy-docker-compose.yml`, gate the job on the default branch, reference `production`, and use `docker compose up --wait` with a bounded timeout.
- [x] Document the branch, environment, and startup checks in `deployment-docker-compose.md`.
- [x] Validate both Compose configurations, workflow and Bash syntax, and the workflow security scan. Run container checks in an isolated Compose project if the local Docker daemon is accessible.

## Verification results

- Parsed all 12 workflows, checked their inline Bash, and matched every action reference to the lockfile.
- Verified eight Playwright gate scenarios and seven simulated release API scenarios. Ran release note extraction against a temporary Git repository with a newer commit on the default branch.
- Validated both Compose configurations. Built the app, applied migrations, and checked the API and homepage in a disposable Compose project.
- Ran Zizmor offline and the full `uv run prek run --all-files` suite. The full suite ran in a temporary repository copy.
