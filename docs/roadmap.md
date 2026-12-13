# Roadmap

The ordered list of work for Circulation Desk across both repositories: this
one (`web`, the Next.js frontend) and
[`circulation-desk-api`](https://github.com/AnielaRG/circulation-desk-api)
(`api`, the NestJS backend). Each task is small enough to review in one sitting
and ends in one pull request. The file is written to be read by people and by
tooling alike, so every task follows the same format.

## Format

```markdown
### T-000 Short imperative title

- status: todo | in-progress | review | done
- repo: web | api | both
- depends on: T-000, T-000 | none
- owner: implementer | maintainer
- stops for: plan | boundary | decision | none
- goal: one sentence — what exists afterwards that did not exist before
- acceptance: what must be true before the task counts as done
- review focus: what the final review should look at hardest (optional)
```

**Choosing the next task:** the first task with `status: todo` whose
dependencies are all `done`. To work in one repository only, skip tasks whose
`repo` does not match.

**owner** — `implementer` writes the change; `maintainer` makes the decision or
writes it herself.

**stops for** — where work pauses for the maintainer, in addition to the final
review that every task gets:

- `plan` — `implementer` proposes a plan and waits for approval
- `boundary` — the task touches the server/client boundary, which the
  maintainer decides (see `CLAUDE.md`, "Red zone")
- `decision` — a choice with a real alternative; the outcome is recorded as an
  ADR in the repository it affects

Values that live in code or configuration — loan limits, loan period,
dependency versions — are referenced, not restated here.

---

## Phase 0 — Built so far

### T-001 Manage books through the API

- status: done
- repo: api
- depends on: none
- owner: maintainer
- stops for: none
- goal: books can be created, listed with pagination, read, updated and deleted
- acceptance: deleting a book with loan history is refused with 409

### T-002 Register members through the API

- status: done
- repo: api
- depends on: none
- owner: maintainer
- stops for: none
- goal: members can be created and read
- acceptance: validation errors return 400, unknown members 404

### T-003 Borrow and return books

- status: done
- repo: api
- depends on: T-001, T-002
- owner: maintainer
- stops for: none
- goal: a member can borrow an available book and return it
- acceptance: borrowing runs in a transaction with row locks; a partial unique index allows one active loan per book; limits come from `loan-rules.ts`

### T-004 Check the API in CI

- status: done
- repo: api
- depends on: T-003
- owner: maintainer
- stops for: none
- goal: unit and e2e tests run against a real database on every push

### T-005 Set up the web tooling

- status: done
- repo: web
- depends on: none
- owner: maintainer
- stops for: none
- goal: strict TypeScript, formatting, linting, Vitest and CI are in place

---

## Phase 1 — Working agreement with agents

### T-010 Switch to the implement-and-review workflow

- status: done
- repo: web
- depends on: T-005
- owner: maintainer
- stops for: none
- goal: `implementer` is the only writing agent; review agents stay read-only
- acceptance: Claude Code names the six project agents when asked; `reviewer` cannot write a file because it has no write tool; no file mentions `scaffolder`

### T-011 Record every agent action in an audit log

- status: done
- repo: web
- depends on: T-010
- owner: implementer
- stops for: plan
- goal: every command, file edit, auto-mode permission denial and subagent start or stop is appended to a local log, whichever agent performed it
- acceptance: the hook stores the full event input rather than selected fields, so it does not depend on each tool's input shape; the log directory is git-ignored; one session of real work produces entries for a command, an edit and a subagent, each with its session id; tool-call entries made inside a subagent carry its `agent_type`, while the main session's tool-call entries have none
- review focus: does the log capture actions inside subagents, and does a failing hook ever block work it was only meant to observe?

### T-012 Block actions reserved for the maintainer

- status: done
- repo: web
- depends on: T-011
- owner: implementer
- stops for: plan
- goal: a pre-tool hook denies pushing, committing, destructive deletes, edits to secret files, and edits under `src/app/` that have not been approved
- acceptance: each blocked action has a recorded check showing the denial and the reason the agent receives; each blocked attempt appears in the audit log as a `PreToolUse` entry; nothing previously allowed is blocked by accident; agents change files only through Edit and Write — shell commands that modify files (truncate, sed -i, perl -i, output redirection into tracked files) are denied
- review focus: is each rule enforced by the hook rather than requested in prose, and is the `src/app/` rule narrow enough not to stop ordinary work?

### T-013 Run the checks automatically after agent edits

- status: todo
- repo: web
- depends on: T-010
- owner: implementer
- stops for: plan
- goal: a Claude Code hook runs format, lint, typecheck and tests after `implementer` changes files
- acceptance: the hook format is verified against the current Claude Code documentation, not written from memory; a deliberately failing test is reported back to the agent

### T-014 Bring the agents to the API

- status: done
- repo: api
- depends on: T-010
- owner: implementer
- stops for: plan
- goal: the API repository has the implementer, reviewer, debugger and tutor agents and an implement-and-review section in its `CLAUDE.md`, with the database schema and the HTTP contract as its red zone
- acceptance: agent rules are adapted to the API's scripts and conventions (npm, oxlint, Vitest unit and e2e, SQL migrations) rather than copied; the existing `AGENTS.md` and NestJS skills are kept; stale template lines in `AGENTS.md` are removed; Claude Code names the four agents when asked; `reviewer` cannot write a file because it has no write tool
- review focus: does any rule still assume Next.js or pnpm?

### T-015 Bring the hooks to the API

- status: todo
- repo: api
- depends on: T-011, T-012, T-013, T-014
- owner: implementer
- stops for: plan
- goal: the API repository has the same audit log, blocking rules and checks hook as the web repository
- acceptance: the checks hook runs the API's own lint and unit tests; e2e tests stay manual because they need a running database; blocked actions are adapted to the API's layout; edits to migrations and entity files are denied unless approved (the schema is the maintainer's decision); `docker compose down -v` is denied

---

## Phase 2 — Decisions before building further

### T-020 Make one source of truth for the lending rules

- status: todo
- repo: both
- depends on: none
- owner: maintainer
- stops for: decision
- goal: the web readme and the API agree on loan limits, loan period, renewals and fines
- acceptance: the API's `loan-rules.ts` is the single source; the web readme's Domain table either matches it or points to it; renewals and fines are explicitly in or out of scope

### T-021 Decide whether a book is a title or a copy

- status: todo
- repo: api
- depends on: none
- owner: maintainer
- stops for: decision
- goal: a recorded choice between keeping `Book` as a single borrowable item and splitting it into titles and copies
- acceptance: the ADR states what a reservation attaches to under the chosen model and what the migration would cost

### T-022 Decide how the web app talks to the API

- status: todo
- repo: web
- depends on: none
- owner: maintainer
- stops for: decision
- goal: a recorded choice for the API client — generated from the OpenAPI document or written by hand — and for how responses are validated
- acceptance: the ADR covers where the API base URL comes from, whether requests run only on the server (which removes the need for CORS), and how API errors reach the UI; API routes the web app uses declare their response schemas in OpenAPI before a client is generated from it

### T-023 Align the web directory layout with an API-backed frontend

- status: todo
- repo: web
- depends on: T-022
- owner: maintainer
- stops for: decision
- goal: `CLAUDE.md` describes the layout the code will actually use
- acceptance: the "Directory layout" convention says where the API client, feature code and shared components live, and nothing in it assumes a database inside the web app

---

## Phase 3 — API: loans, reservations and access

### T-030 List a member's loans

- status: done
- repo: api
- depends on: T-003
- owner: implementer
- stops for: plan
- goal: `GET /members/:id/loans` returns a member's loans filtered by status — current, overdue or returned — with pagination
- acceptance: overdue is derived from the due date at request time, not stored; one clock is used consistently between the query and the pure `isOverdue` function; an unknown member returns 404 and a member without loans an empty page; an invalid status returns 400; unit tests cover the exact due moment and one second on each side
- review focus: where "now" comes from, and whether the query and the pure function can ever disagree

### T-031 List overdue loans

- status: done
- repo: api
- depends on: T-030
- owner: implementer
- stops for: none
- goal: `GET /loans/overdue` returns every overdue loan with its member and book, paginated
- acceptance: any new index is justified with `EXPLAIN` output, not added in advance; `borrow` and `returnLoan` read the time from `Clock`, so every time the API records or compares comes from one source, and a loan returned after its due date is covered by an e2e test

### T-032 Search and sort books

- status: todo
- repo: api
- depends on: T-001
- owner: implementer
- stops for: plan
- goal: the books list accepts a search term and a sort field and direction
- acceptance: only whitelisted fields can be sorted; invalid parameters return 400; e2e tests cover search, both sort directions and an empty result

### T-033 Queue reservations

- status: todo
- repo: api
- depends on: T-020, T-021, T-003
- owner: implementer
- stops for: plan
- goal: members can join a queue for an item that is on loan, and borrowing respects the queue order
- acceptance: a member cannot hold two places in the same queue; joining and borrowing use the same locking order as borrowing today; the reservation target follows the T-021 decision
- review focus: the race between a return, the first reservation in the queue and a walk-up borrow

### T-034 Renew a loan

- status: todo
- repo: api
- depends on: T-020, T-033
- owner: implementer
- stops for: decision
- goal: a member can extend an active loan within the renewal limit
- acceptance: skipped if T-020 leaves renewals out of scope; whether a loan can be renewed while others are queued is decided and recorded first

### T-035 Charge fines on late returns

- status: todo
- repo: api
- depends on: T-020, T-030
- owner: implementer
- stops for: plan
- goal: returning an overdue loan records a fine following the agreed rules
- acceptance: skipped if T-020 leaves fines out of scope; money is stored as integer minor units; the fine cap is covered by a test

### T-036 Authenticate librarians

- status: todo
- repo: api
- depends on: T-031
- owner: implementer
- stops for: decision
- goal: returns and the overdue list require a signed-in librarian
- acceptance: the authentication approach is recorded as an ADR; tests cover a missing token, a member token and a librarian token

### T-037 Let members sign in

- status: todo
- repo: both
- depends on: T-036
- owner: implementer
- stops for: decision
- goal: a member can sign in and see only their own loans and reservations
- acceptance: the member id comes from the session, never from a request parameter the member controls

### T-038 Fix the foreign-key error code and the e2e book setup

- status: done
- repo: api
- depends on: T-003
- owner: implementer
- stops for: none
- goal: `FOREIGN_KEY_VIOLATION` holds the foreign-key code and the e2e setup asserts that a book was created
- acceptance: the constant is `23503`, not the unique-violation code, or it is removed if no code path can raise a foreign-key violation; `createBook` in the e2e setup fails when the request does not return 201

### T-039 Reject a page number the database cannot serve

- status: todo
- repo: api
- depends on: T-030
- owner: implementer
- stops for: decision
- goal: a very large `page` returns 400 instead of 500 on every paginated route
- acceptance: the upper bound and how it is derived are recorded; validation covers every paginated route (`GET /books`, `GET /members/:id/loans`, `GET /loans/overdue`); e2e tests show the bound and one past it

---

## Phase 4 — Web: connect to the API

### T-040 Add the API access layer

- status: todo
- repo: web
- depends on: T-022, T-023, T-012
- owner: implementer
- stops for: plan
- goal: the web app reads from the API through one typed, server-only layer
- acceptance: the base URL comes from a validated environment variable; 400, 404 and 409 responses become typed errors the UI can render; tests use MSW at the network boundary, not mocks of project modules

### T-041 Render the catalogue as a server component

- status: todo
- repo: web
- depends on: T-040
- owner: implementer
- stops for: boundary
- goal: `/catalogue` lists books from the API with pagination
- acceptance: the table receives ready data and holds no state; the page works with JavaScript disabled

### T-042 Keep search and sort order in the URL

- status: todo
- repo: web
- depends on: T-041, T-032
- owner: implementer
- stops for: boundary
- goal: search and sort survive a reload and can be shared as a link
- acceptance: sorting is a link with `aria-sort` on the header; only the search field is a client component; `searchParams` handling is checked against the installed Next.js docs
- review focus: is `"use client"` at the smallest possible unit?

### T-043 Show a member their loans

- status: todo
- repo: web
- depends on: T-040, T-030
- owner: implementer
- stops for: boundary
- goal: a member page lists active, overdue and returned loans
- acceptance: loading, empty and error states are all handled; overdue loans are visually distinct without relying on colour alone

### T-044 Borrow and return from the UI

- status: todo
- repo: web
- depends on: T-043, T-036
- owner: implementer
- stops for: boundary
- goal: a librarian can lend and take back a book from the web app
- acceptance: mutations run on the server; every refusal from the API shows its reason; the page reflects the change without a manual reload

### T-045 Reserve from the UI

- status: todo
- repo: web
- depends on: T-033, T-043
- owner: implementer
- stops for: boundary
- goal: a member can join and leave a reservation queue and see their position
- acceptance: a refused reservation shows the API's reason

### T-046 Record what works today

- status: todo
- repo: both
- depends on: T-041
- owner: implementer
- stops for: none
- goal: both readmes describe what a visitor can actually use, and link to each other
- acceptance: neither readme claims anything that is not built

---

## Phase 5 — AI features

### T-050 Route reservations through a state graph

- status: todo
- repo: web
- depends on: T-045
- owner: implementer
- stops for: decision
- goal: a LangGraph workflow takes a natural-language request and either suggests a loan, joins a queue or explains a refusal
- acceptance: the model only parses language and drafts text; the API makes every decision; the graph pauses for confirmation before any write; every branch has a test with a fake model
- review focus: could any model output bypass a rule the API enforces?

### T-051 Add a read-only catalogue assistant

- status: todo
- repo: web
- depends on: T-042
- owner: implementer
- stops for: boundary
- goal: a chat answers questions about the catalogue and availability through tools
- acceptance: tool inputs are validated; the assistant reaches data only through the API access layer; usage is rate-limited

### T-052 Let the assistant act on a member's behalf

- status: todo
- repo: web
- depends on: T-051, T-045, T-037
- owner: implementer
- stops for: plan
- goal: the assistant can reserve after the member confirms
- acceptance: identity comes from the session, never from tool arguments; a test shows that a request to act for another member fails

---

## Phase 6 — Ship

### T-060 Deploy a public demo

- status: todo
- repo: both
- depends on: T-046
- owner: implementer
- stops for: decision
- goal: the API, its database and the web app run at public URLs with seeded data
- acceptance: both readmes link the demo; secrets live only in the hosting platforms

### T-061 Add end-to-end tests for the main journeys

- status: todo
- repo: web
- depends on: T-044, T-045
- owner: implementer
- stops for: plan
- goal: browse, borrow, return and reserve are covered end to end
- acceptance: tests run in CI against a seeded API

### T-062 Review the main journeys for accessibility

- status: todo
- repo: web
- depends on: T-044, T-045
- owner: maintainer
- stops for: none
- goal: `a11y-reviewer` walks every main journey by keyboard and screen reader
- acceptance: findings are fixed or recorded as known issues
