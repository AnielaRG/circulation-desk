# Circulation Desk

The web app of a library circulation system: catalogue, loans, returns, renewals
and reservations. Built as a study of the Next.js App Router — server-first data
access, with the lending rules kept out of the UI.

**Status: in progress.** The sections below describe what exists today. Anything
not listed has not been built yet.

## What works today

- Project scaffold, TypeScript strict configuration, formatting and linting
- Continuous integration on every push and pull request
- A server-only API client for listing and reading books, with checked responses
  and typed errors; no page uses it yet

## Related repositories

- [`circulation-desk-api`](https://github.com/AnielaRG/circulation-desk-api) —
  the NestJS and PostgreSQL backend that holds the data and the lending rules
- [`circulation-desk-mcp`](https://github.com/AnielaRG/circulation-desk-mcp) —
  a Python MCP server that gives AI agents access to the API

Work on all three is planned in one [roadmap](docs/roadmap.md).

## Domain

A book is a title with one or more copies, and members borrow copies. The API
decides whether a book can be lent; this app only shows the result.

| Rule                           | Value   | Status                            |
| ------------------------------ | ------- | --------------------------------- |
| Loan period                    | 14 days | enforced by the API               |
| Active loans per member        | 3       | enforced by the API               |
| Active loans per copy          | 1       | enforced by the API               |
| Copies of one book per member  | 1       | enforced by the API               |
| Borrowing with an overdue loan | refused | enforced by the API               |
| Renewals per loan              | 2       | planned                           |
| Fines                          | —       | not planned for the first version |

The values live in the API's
[`loan-rules.ts`](https://github.com/AnielaRG/circulation-desk-api/blob/main/src/loans/loan-rules.ts).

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

Start [`circulation-desk-api`](https://github.com/AnielaRG/circulation-desk-api)
first; it listens on port 3000. Then, in this repository:

```bash
pnpm install
cp .env.example .env.local
pnpm dev
```

Then open <http://localhost:3001>.

```bash
pnpm format:check   # formatting
pnpm lint           # correctness
pnpm typecheck      # types
pnpm test:run       # unit tests
pnpm build          # production build
```

Continuous integration runs all of them on every push and pull request.

## Decisions

Choices with a real alternative are listed in the [roadmap](docs/roadmap.md).
Each one gets its own record, stating the alternative and the reason it was not
taken, in the repository it affects.

## Working with AI

Assistant rules and agent definitions live in `CLAUDE.md` and `.claude/agents/`.
Code is written by an `implementer` agent and reviewed by a read-only `reviewer`
before the maintainer reviews it last and commits. The server/client boundary is
decided by the maintainer, not by an agent.

Review agents hold read-only tool access, enforced in their definitions rather
than requested in prose. Every agent action is recorded locally in `.claude/audit/`,
a git-ignored directory.
