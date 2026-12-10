# Circulation Desk

A library circulation system: catalogue search, loans, returns, renewals and
reservations. Built as a study of the Next.js App Router — server-first data
access, a typed domain layer, and lending rules kept out of the UI.

**Status: in progress.** The sections below describe what exists today. Anything
not listed has not been built yet.

## What works today

- Project scaffold, TypeScript strict configuration, formatting and linting
- Continuous integration on every push and pull request

## Domain

The rules the application exists to enforce, in one place:

| Rule                    | Value             |
| ----------------------- | ----------------- |
| Loan period             | 30 days           |
| Active loans per member | 5                 |
| Renewals per loan       | 2                 |
| Fine per overdue day    | 0.50              |
| Fine cap per loan       | 30.00             |
| Borrowing blocked above | 20.00 outstanding |

A **title** is a work; a **copy** is a physical object on a shelf. Members
borrow copies, not titles — which is why availability is a count rather than a
boolean, and why reservations queue against a title while loans attach to a
copy.

Money is stored as integer minor units. Lending decisions are pure functions
returning a discriminated union, so every refusal carries a reason the
interface can render and a test can assert.

## Stack

| Choice             | Reason                                                                         |
| ------------------ | ------------------------------------------------------------------------------ |
| Next.js App Router | Server Components keep query logic and its data on the server                  |
| TypeScript, strict | Plus `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes`               |
| Tailwind CSS       | Semantic tokens in `globals.css`; components never reference raw colour values |
| pnpm               | Pinned via `packageManager`                                                    |

Versions are declared in `package.json` — the runtime under `devEngines`, the
package manager under `packageManager`. They are deliberately not restated here
— a README that names a version is a README that eventually lies.

## Getting started

```bash
pnpm install
pnpm dev
```

Then open <http://localhost:3000>.

```bash
pnpm format:check   # formatting
pnpm lint           # correctness
pnpm typecheck      # types
pnpm test:run       # unit tests
pnpm build          # production build
```

Continuous integration runs all of them on every push and pull request.

## Decisions

Choices with a real alternative are recorded in `docs/adr/`, one file each,
stating the alternative and the reason it was not taken.

## Working with AI

Assistant rules and agent definitions live in `CLAUDE.md` and `.claude/agents/`.
Code is written by an `implementer` agent and reviewed by a read-only `reviewer`
before the maintainer reviews it last and commits. The server/client boundary is
decided by the maintainer, not by an agent.

Review agents hold read-only tool access, enforced in their definitions rather
than requested in prose. Every agent action is recorded locally in `.claude/audit/`,
a git-ignored directory.
