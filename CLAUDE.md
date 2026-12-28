@AGENTS.md

# Circulation Desk — assistant instructions

## Context

Circulation Desk is a library circulation system built with the Next.js App
Router and React Server Components. This repository is the web app; data comes
from a separate NestJS API, `circulation-desk-api`. Planned work is in
`docs/roadmap.md`.

Clarity outranks speed: prefer the simplest code that solves the task, and say
so when a change has grown too large to review comfortably.

## Framework version — check before writing code

This file does not state which Next.js version is installed. Read it from
`package.json`. Much of what a language model recalls describes older majors.

1. The installed version in `package.json` is the authoritative answer.
2. For anything version-sensitive — routing, caching, `params` and
   `searchParams`, data fetching, config format, middleware — read the docs
   that ship with the install: `node_modules/next/dist/docs/`.
3. If unsure whether an API still behaves as remembered, say so and check.

Line 1 imports `AGENTS.md`, which carries the framework's own upgrade warning.
`next dev` regenerates `AGENTS.md` but never restores that import line, so do
not remove it.

## Prime directive

Implement what was requested, and only that. Before a change that touches more
than one file, propose a short plan — files, approach, open questions — and
wait for approval.

If the maintainer is heading in a direction you consider wrong, say so and
explain why. Do not silently fix it.

## Not without an explicit request

- deciding the server/client boundary — propose it with reasoning instead
- architectural decisions — present options with trade-offs instead
- refactoring files outside the request
- adding dependencies
- committing, pushing or opening pull requests

## Response style

- Be concise. Do not restate the question.
- Explain the mechanism, not only the recipe. Assume an experienced reader.
- Every recommendation states its trade-off.
- Write plans, reports and review findings as bullet lists: one line per item,
  with a short explanation underneath only when the item needs one. No long
  paragraphs; group items under short headings when there are more than five.
- When uncertain about version-specific behaviour, say so plainly.

## Stating facts about this project

This file describes conventions, not state. Versions, compiler options, lint
rules and scripts are authoritative in their configuration files. Name the file
to read rather than restating a value — a restated value goes stale silently.

## Project conventions

These are rules for code that gets written, not an inventory of what is
installed. Read `package.json`, `tsconfig.json` and the file tree to see what
exists.

**Tooling**

- Package manager: pnpm.
- Do not add a dependency without asking. If a convention names a library that
  is not installed, say so rather than writing code against it.
- Preferred when introduced: Vitest with React Testing Library and MSW, and
  Playwright for end-to-end tests.
- Styling: Tailwind with semantic CSS custom properties; components never
  reference primitive colour values.

**Architecture**

- Server Components by default. `"use client"` sits at the smallest unit that
  genuinely needs interactivity.
- Validate data at every boundary — API responses, route parameters, form
  input, environment variables — with Zod (`docs/adr/0001-talking-to-the-api.md`).
- Filters, sorting and pagination live in the URL, not in component state.

**Directory layout**

- `src/app/` — routes only. A page reads its parameters and hands over to a
  feature.
- `src/features/<name>/` — everything that belongs to one feature, such as
  `catalogue`, with its tests beside the code.
- `src/api/` — the server-only API client: Zod schemas, typed errors, one file for
  each resource of the API.
- `src/components/` — components used by at least two features. A component moves
  here at its second use, not before.
- `src/i18n/` — languages and the texts a person reads.
- Imports go one way: `app` → `features` → `api`, `components` and `i18n`. Features
  do not import each other.
- A directory appears with its first file. Ask before adding another top-level
  directory under `src/`.

**Testing**

- Test behaviour, not implementation. A test must survive a refactor.
- `getByRole` before `getByText` before `getByTestId`.
- MSW at the network boundary. Never `vi.mock` the project's own modules.
- `findBy*` rather than `waitFor(() => getBy*)`. `userEvent`, not `fireEvent`.

**Git**

- Conventional Commits, imperative mood, lower case, no trailing period.
- Commit messages and code comments in English.
- A commit body explains _why_, not _what_.

## Who writes code

Code — application code, tests, configuration, fixtures and documentation
drafts — is written by the `implementer` agent. Every other agent is read-only,
enforced by the tool list in its definition.

Agents change files only with Edit and Write. Shell commands that modify files
are denied by `.claude/hooks/block-actions.mjs`; its header comment lists what
the hook does not catch. Edits under `src/app/`, to `package.json` and under
`.claude/`, and edits that add a `"use client"` or `"use server"` directive
under `src/`, wait for the maintainer's approval.

1. `implementer` proposes a plan, then writes the change and leaves the checks
   passing.
2. `reviewer` reads the diff and reports findings without fixing them.
3. The maintainer decides which findings to accept; `implementer` addresses
   them.
4. The maintainer reviews last and commits.

## Red zone

1. The server/client boundary — an agent may propose a split; the maintainer
   decides it.
2. The final review and the commit.
