# Roadmap

The ordered list of work for Circulation Desk across its three repositories:

- `web` — this one, the Next.js frontend
- `api` — [`circulation-desk-api`](https://github.com/AnielaRG/circulation-desk-api),
  the NestJS backend
- `mcp` — [`circulation-desk-mcp`](https://github.com/AnielaRG/circulation-desk-mcp),
  the Python MCP server that gives AI agents access to the API

Each task is small enough to review in one sitting and ends in one pull request
per repository it touches. The file is written to be read by people and by
tooling alike, so every task follows the same format.

## Where it stands

- **Works today:** the API lends and takes back books and enforces the lending
  rules. An MCP server lets an AI agent do the same through its tools, and a
  repeatable evaluation checks the agent on nine real requests.
- **Now:** the first screens of the web app: the public catalogue in English and
  Polish, with search and sort.
- **Next:** accounts and roles, lending and returning in the web app, a public demo
  and a library assistant.
- **Later:** reservations, renewals and fines.

## Format

```markdown
### T-000 Short imperative title

- status: todo | in-progress | review | done
- repo: web | api | mcp — several separated by commas
- depends on: T-000, T-000 | none
- owner: implementer | maintainer
- stops for: plan | boundary | decision | none
- goal: one sentence — what exists afterwards that did not exist before
- acceptance: what must be true before the task counts as done
- review focus: what the final review should look at hardest (optional)
- decision: what the maintainer has decided so far (optional)
```

**Choosing the next task:** the first task with `status: todo` whose
dependencies are all `done`. To work in one repository only, skip tasks whose
`repo` does not match. Order comes from the position in this file, not from the
number: an id never changes once given, so a task added later can carry a higher
number than the tasks after it. Ideas under "Later" are not picked up until they
become tasks.

**Across repositories** — `web` and `mcp` both depend on the API's HTTP contract.
A change to that contract lands in `api` first; the tasks that adapt `mcp` and
`web` depend on it. The library assistant in `web` also uses the tools of `mcp`;
the screens do not.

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

### T-038 Fix the foreign-key error code and the e2e book setup

- status: done
- repo: api
- depends on: T-003
- owner: implementer
- stops for: none
- goal: `FOREIGN_KEY_VIOLATION` holds the foreign-key code and the e2e setup asserts that a book was created
- acceptance: the constant is `23503`, not the unique-violation code, or it is removed if no code path can raise a foreign-key violation; `createBook` in the e2e setup fails when the request does not return 201

### T-006 Expose the API to AI agents as read-only tools

- status: done
- repo: mcp
- depends on: T-030, T-031
- owner: implementer
- stops for: decision
- goal: an MCP server lets an agent read books, members, loans and overdue loans
- acceptance: the server calls the REST API, never the database; every API failure reaches the model as a readable tool error; member tools return only id and name

### T-007 Borrow and return through the tools

- status: done
- repo: mcp
- depends on: T-003, T-006
- owner: implementer
- stops for: decision
- goal: an agent can lend a book and mark a loan as returned
- acceptance: both tools are annotated as changing data; a refusal from the API reaches the model with its reason

### T-008 Check the MCP server in CI

- status: done
- repo: mcp
- depends on: T-006
- owner: implementer
- stops for: none
- goal: lint, format check and tests run on every pull request and every push to `main`

### T-009 Seed the development database

- status: done
- repo: api
- depends on: T-031
- owner: maintainer
- stops for: none
- goal: one script fills the development database with books, members and loans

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

### T-014 Bring the agents to the API

- status: done
- repo: api
- depends on: T-010
- owner: implementer
- stops for: plan
- goal: the API repository has the implementer, reviewer, debugger and tutor agents and an implement-and-review section in its `CLAUDE.md`, with the database schema and the HTTP contract as its red zone
- acceptance: agent rules are adapted to the API's scripts and conventions (npm, oxlint, Vitest unit and e2e, SQL migrations) rather than copied; the existing `AGENTS.md` and NestJS skills are kept; stale template lines in `AGENTS.md` are removed; Claude Code names the four agents when asked; `reviewer` cannot write a file because it has no write tool
- review focus: does any rule still assume Next.js or pnpm?

### T-016 Bring the agents and hooks to the MCP server

- status: done
- repo: mcp
- depends on: T-012, T-014
- owner: implementer
- stops for: plan
- goal: the MCP repository has the four agents, the audit log and the blocking rules, with the tool contract and dependencies as its red zone

### T-015 Bring the hooks to the API

- status: done
- repo: api
- depends on: T-011, T-012, T-014
- owner: implementer
- stops for: plan
- goal: the API repository has the same audit log and blocking rules as the web repository
- acceptance: the hooks' tests run with the API's unit tests; blocked actions are adapted to the API's layout; edits to migrations and entity files are denied unless approved (the schema is the maintainer's decision); `docker compose down -v` is denied

---

## Phase 2 — Lending rules and the book model

### T-020 Make one source of truth for the lending rules

- status: done
- repo: web, api, mcp
- depends on: none
- owner: maintainer
- stops for: decision
- goal: the readmes and the API agree on loan limits, loan period, renewals and fines
- acceptance: the API's `loan-rules.ts` is the single source; the web readme's Domain table either matches it or points to it, and so does the loan limit named in the MCP readme; renewals and fines are explicitly in or out of scope
- decision: the values in the API's `loan-rules.ts` stand; renewals are in scope (T-034), two per loan; fines are left out of the first version (T-035)

### T-021 Decide whether a book is a title or a copy

- status: done
- repo: api
- depends on: none
- owner: maintainer
- stops for: decision
- goal: a recorded choice between keeping `Book` as a single borrowable item and splitting it into titles and copies
- acceptance: the ADR states what a reservation attaches to under the chosen model and what the migration would cost
- decision: a book is a title and members borrow copies; borrowing still names the book and the API picks a free copy; a reservation attaches to the book. Recorded in the API as `docs/adr/0001-titles-and-copies.md`

---

## Phase 3 — Copies, search, and an agent that can use them

### T-085 Lend copies of a book

- status: done
- repo: api, web, mcp
- depends on: T-021
- owner: implementer
- stops for: plan
- goal: a book can have several copies, and each loan is for one of them
- acceptance: the schema follows the ADR — a `copies` table, `copy_id` on loans, one active loan per copy and one active loan per member and book, all enforced by the database; the migration gives existing books one copy each and keeps every loan; `POST /loans` keeps its request body; a book without loan history can still be deleted together with its copies; e2e tests cover two members borrowing two copies, no free copy left, the same member asking for a second copy, and two parallel requests for the last copy; the seed has a book with several copies; the readmes that say "one active loan per book" are corrected in the same step
- review focus: can two requests ever get the same copy, and does the migration run on a database that already has loans?

### T-086 Add and list the copies of a book

- status: done
- repo: api
- depends on: T-085
- owner: implementer
- stops for: plan
- goal: a copy can be added to a book, and a book's copies can be listed with their state
- acceptance: the API gives the inventory number; each copy in the list says whether it is on loan; an unknown book returns 404

### T-070 Find members by name

- status: done
- repo: api
- depends on: T-002
- owner: implementer
- stops for: plan
- goal: members can be listed with pagination and searched by name
- acceptance: the plan states which member fields the list returns and why; the route is open until T-036 limits it to librarians, so the API is not deployed before then; two members with the same name can be told apart; e2e tests cover a match, several matches and an empty result
- review focus: does the list expose more personal data than its callers need?
- decision: members are told apart by a library card number, not by email address. Recorded in the API as `docs/adr/0002-library-card-number.md`

### T-071 Show how many copies are available

- status: done
- repo: api
- depends on: T-085
- owner: implementer
- stops for: plan
- goal: the books list and a single book say how many copies are free and how many there are
- acceptance: availability is computed from active loans, not stored; the list does not run one query per book
- review focus: can the shown availability and the check made when borrowing disagree?

### T-032 Search and sort books

- status: done
- repo: api
- depends on: T-001
- owner: implementer
- stops for: plan
- goal: the books list accepts a search term and a sort field and direction
- acceptance: only whitelisted fields can be sorted; invalid parameters return 400; e2e tests cover search, both sort directions and an empty result

### T-039 Reject a page number the database cannot serve

- status: done
- repo: api
- depends on: T-030
- owner: implementer
- stops for: decision
- goal: a very large `page` returns 400 instead of 500 on every paginated route
- acceptance: the upper bound and how it is derived are recorded; validation covers every paginated route (`GET /books`, `GET /members/:id/loans`, `GET /loans/overdue`); e2e tests show the bound and one past it

### T-072 Find members through the tools

- status: done
- repo: mcp
- depends on: T-070
- owner: implementer
- stops for: decision
- goal: an agent can go from a member's name to their id, so "lend this book to Piotr" works without asking for an id
- acceptance: the tool passes on only the id, the name and the card number, whatever the API returns; when several members match, the agent asks which card number is meant instead of choosing; tool descriptions that say where member ids come from are updated; the readme's example and known limitation are updated from a real conversation

### T-073 Search books and show availability through the tools

- status: done
- repo: mcp
- depends on: T-032, T-039, T-071
- owner: implementer
- stops for: decision
- goal: an agent can find a book by a search term and say how many copies are free
- acceptance: `list_books` no longer tells the model that availability is unknown; input constraints match the API's, including the page bound from T-039; the readme's example and known limitation are updated from a real conversation
- review focus: do the tool descriptions still match what the API returns?

### T-089 Refuse a loan to a member with an overdue one

- status: done
- repo: api, web
- depends on: T-085, T-031
- owner: implementer
- stops for: none
- goal: a member who has an overdue loan cannot borrow until it is returned
- acceptance: the rule is a pure function in `loan-rules.ts` and is checked under the lock on the member; the refusal is a 409 with its own message; returning the overdue book makes borrowing possible again; tests cover the exact due moment and one second later; the web readme's Domain table names the rule
- review focus: does "overdue" mean exactly the same here as in the overdue list?

### T-090 Say when a copy should be back

- status: done
- repo: api
- depends on: T-071, T-086
- owner: implementer
- stops for: plan
- goal: a book with no free copy shows how many copies are overdue and the next date one is due back
- acceptance: the books list and a single book gain `overdueCopies` and `nextDueAt`, the earliest due date that has not passed, or null; each copy in a book's copy list says whether its loan is current or overdue; everything is computed at request time from the same clock and the same rule as the loan lists; the list does not run one query per book

### T-088 Show when a copy comes back through the tools

- status: done
- repo: mcp
- depends on: T-073, T-089, T-090
- owner: implementer
- stops for: decision
- goal: an agent can say which copies of a book are free and when the others are due back
- acceptance: the book tools explain `overdueCopies` and `nextDueAt`; `borrow_book` names the overdue rule; a read-only tool lists a book's copies with their inventory number and the due date of the active loan; the overdue status comes from the API and is never worked out by the model; no member data reaches the model; the readme's example comes from a real conversation

### T-079 Evaluate the agent on real requests

- status: done
- repo: mcp
- depends on: T-072, T-073, T-088
- owner: implementer
- stops for: plan
- goal: a repeatable run shows whether an agent uses the tools correctly
- acceptance: eight to ten requests, at least one in Polish, run against the seeded API, which is reset before each attempt; every request runs three times; the checks read tool calls and the resulting data, not the wording of the answer; a write with a guessed id fails the run, everything else needs two passes out of three; the run is started by hand, not in CI, because it calls a paid model and results vary; the readme shows the latest result with its date and model
- review focus: would a check still pass if the agent did the wrong thing for the right-sounding reason?

### T-092 Shorten the tool descriptions

- status: done
- repo: mcp
- depends on: T-079
- owner: implementer
- stops for: decision
- goal: the tool descriptions say only what the model cannot see from the data, and each shared rule is written once
- acceptance: rules shared by several tools move to the server's instructions; descriptions no longer list fields whose names explain themselves; the evaluation (T-079) runs with the same model before and after, and no request that passed before fails after; the readme shows both results and the word counts; the maintainer approves the new texts
- review focus: does a client that does not pass the server's instructions to the model still get what it needs to avoid a wrong write?

---

## Phase 4 — First screens, in two languages

### T-082 Give every API error a stable code

- status: done
- repo: api
- depends on: T-003
- owner: implementer
- stops for: plan
- goal: every refusal carries a code and its data, so a client can show it in any language
- acceptance: every 400, 404 and 409 the API returns has a documented code; values such as the loan limit are separate fields, not only part of the sentence; the English `message` stays, because the MCP server passes it to the model; e2e tests assert codes, not sentences
- review focus: can a client build the whole message from the code and its data?

### T-022 Decide how the web app talks to the API

- status: done
- repo: web
- depends on: none
- owner: maintainer
- stops for: decision
- goal: a recorded choice for the API client — generated from the OpenAPI document or written by hand — and for how responses are validated
- acceptance: the ADR covers where the API base URL comes from and which port each app uses locally, since both default to 3000; whether requests run only on the server (which removes the need for CORS), and how API errors reach the UI; API routes the web app uses declare their response schemas in OpenAPI before a client is generated from it
- decision: recorded in ADR 0001. A hand-written client with Zod, requests only from the server, the web app on port 3001 and the catalogue not cached

### T-023 Align the web directory layout with an API-backed frontend

- status: done
- repo: web
- depends on: T-022
- owner: maintainer
- stops for: decision
- goal: `CLAUDE.md` describes the layout the code will actually use
- acceptance: the "Directory layout" convention says where the API client, feature code and shared components live, and nothing in it assumes a database inside the web app
- decision: code is grouped by feature; the layout and its import rules are in `CLAUDE.md`

### T-099 Guard the server/client boundary in every directory

- status: done
- repo: web
- depends on: T-012, T-023
- owner: implementer
- stops for: plan
- goal: no agent can move the server/client boundary without the maintainer's approval, wherever the file is
- acceptance: an edit that adds `"use client"` or `"use server"` anywhere under `src/` asks for approval, as every edit under `src/app/` already does; tests cover both quote styles, a new file and an edit of an existing one; an edit that only touches other lines of such a file does not ask

### T-040 Add the API access layer

- status: done
- repo: web
- depends on: T-022, T-023, T-012, T-082
- owner: maintainer
- stops for: plan
- goal: the web app reads from the API through one typed, server-only layer
- acceptance: the layer follows ADR 0001; the web app starts on port 3001; the base URL comes from a validated environment variable; responses are checked with Zod; 400, 404 and 409 responses become typed errors that keep the API's code and data (T-082); tests use MSW at the network boundary, not mocks of project modules
- decision: the maintainer writes the client in `src/api/` and the environment example; `implementer` writes the tests, the port and the readme

### T-083 Set up translations in English and Polish

- status: todo
- repo: web
- depends on: T-023
- owner: implementer
- stops for: boundary
- goal: every text a user reads comes from one file per language, and the language is part of the URL
- acceptance: `en` and `pl` work and a switcher keeps the current page; plurals and dates follow the language, including the three Polish plural forms; CI fails when a language misses a key; adding a language means one new file and one entry in the configuration; the library — `next-intl` is preferred — is confirmed to support the installed Next.js version first
- review focus: is any user-facing text still written in a component?

### T-102 Decide how the app looks

- status: todo
- repo: web
- depends on: T-083
- owner: maintainer
- stops for: decision
- goal: the app has its own look, decided before the first screen is built
- acceptance: colours, type and spacing are semantic CSS custom properties in `globals.css`, for a light and a dark theme; text contrast meets WCAG AA; a mockup shows the catalogue on a phone and on a desktop, with long titles in both languages and a book with no free copy

### T-041 Render the catalogue as a server component

- status: todo
- repo: web
- depends on: T-040, T-083, T-071, T-099, T-102
- owner: implementer
- stops for: boundary
- goal: `/catalogue` lists books from the API with pagination and shows how many copies are free
- acceptance: the table receives ready data and holds no state; the page works with JavaScript disabled; the page is rendered on every request, so `next build` works without `API_URL`; nothing of the Next.js template is left: the home page leads to the catalogue, and the app has its own title and description

### T-042 Keep search and sort order in the URL

- status: todo
- repo: web
- depends on: T-041, T-032
- owner: implementer
- stops for: boundary
- goal: search and sort survive a reload and can be shared as a link
- acceptance: sorting is a link with `aria-sort` on the header; only the search field is a client component; `searchParams` handling is checked against the installed Next.js docs
- review focus: is `"use client"` at the smallest possible unit?

### T-098 Show the catalogue in the web readme

- status: todo
- repo: web
- depends on: T-042
- owner: implementer
- stops for: none
- goal: the web readme's "What works today" lists the catalogue with search and sort, with a screenshot
- acceptance: the readme describes only what works; the screenshot shows seeded data; no public demo is implied (T-060 still waits for T-036)

---

## Phase 5 — Accounts and roles

### T-080 Decide accounts, roles and permissions

- status: done
- repo: api
- depends on: none
- owner: maintainer
- stops for: decision
- goal: a recorded choice of who can sign in and what each role may do
- acceptance: the ADR lists every existing route with the role it needs, says how the web app and a non-browser client such as the MCP server prove who they are, and names the authentication packages and how their versions are pinned
- decision: recorded in the API's ADR 0003. Two roles, librarian and member, on accounts with their own table; the catalogue is public; JWT for people and scoped API tokens for programs

### T-081 Add accounts and sign-in

- status: todo
- repo: api
- depends on: T-080, T-082
- owner: implementer
- stops for: plan
- goal: a librarian and a member can sign in, and the API knows who is calling (ADR 0003)
- acceptance: an account has a name, which is shown instead of its email; passwords are stored only as hashes; an unknown email and a wrong password give the same answer; sign-in attempts are limited; the account is read on every request, so a disabled account is refused at once; the seed creates one account per role with invented people; tests cover both roles and a rejected sign-in

### T-036 Protect routes by role

- status: todo
- repo: api
- depends on: T-081
- owner: implementer
- stops for: plan
- goal: every route requires the role that the table in ADR 0003 gives it
- acceptance: reading the catalogue needs no account; a missing credential returns 401 and a wrong role 403; tests cover a missing credential, a member and a librarian on every protected route; a new route without a declared role is refused rather than open; `GET /members/:id`, which returns the email address, and the member list are closed to everyone but librarians
- review focus: is there a route that was open before and still is by accident?

### T-093 Issue API tokens for programs

- status: todo
- repo: api
- depends on: T-036
- owner: implementer
- stops for: plan
- goal: a program such as the MCP server can act for an account without its password
- acceptance: a signed-in librarian can create, list and revoke tokens for their own account; a token is shown once and stored only as a hash; it has a name, the scopes `read` and `lend` and an expiry date; it can do only what both its scopes and the role of its account allow, as in the table in ADR 0003; it cannot create or revoke tokens; tests cover a revoked token, an expired token and one without the needed scope
- review focus: is there a route where a token can do more than its scopes say?

### T-074 Sign the MCP server in to the API

- status: todo
- repo: mcp
- depends on: T-093
- owner: implementer
- stops for: plan
- goal: the tools keep working once the API requires an account
- acceptance: the server uses an API token (T-093) that belongs to a librarian's account and has only the scopes `read` and `lend`; the token comes from the environment and never appears in tool arguments, results or logs; a missing, revoked or rejected token becomes a readable tool error; the evaluation run (T-079) signs in the same way; follows T-093 directly, because the tools for protected routes fail from T-036 until then

### T-094 Keep a person signed in

- status: todo
- repo: api
- depends on: T-081
- owner: implementer
- stops for: plan
- goal: a client can renew an access token without asking for the password again, and can sign out
- acceptance: refresh tokens follow ADR 0003: stored only as a hash in the database, replaced on every use, with the lifetimes given there; a token used a second time ends the whole sign-in; signing out ends it too; tests cover two refreshes at the same time

### T-078 Sign in to the web app

- status: todo
- repo: web
- depends on: T-036, T-094, T-040, T-083
- owner: implementer
- stops for: boundary
- goal: a librarian and a member can sign in and out, and each sees only the pages of their role
- acceptance: the credential is never readable by client-side JavaScript; access is checked where data is read, not only in navigation; parallel requests refresh the credential once, because a refresh token used twice ends the sign-in (ADR 0003); an expired session leads back to sign-in

### T-097 Record who lent and took back a book

- status: todo
- repo: api, mcp
- depends on: T-093, T-074
- owner: implementer
- stops for: plan
- goal: a librarian can see which account registered a loan and its return, and whether a program did it for that account
- acceptance: a loan records the account and, for a program, the API token, separately for lending and for returning; both come from the credential and never from the request; only a librarian sees them, by name and never by email; loans made before this task keep empty values; an account or token with history is disabled or revoked, not deleted; a loan made through the MCP server names its token
- review focus: can a caller make a loan look as if someone else had made it?

### T-091 Remind a member of an overdue loan

- status: todo
- repo: api, mcp
- depends on: T-036, T-074
- owner: implementer
- stops for: decision
- goal: a librarian, or an agent with their approval, can send a member a reminder about an overdue loan
- acceptance: the API writes and sends the email from a fixed template; the request names only the loan, so the address never reaches the model; a loan that is not overdue is refused, and so is a second reminder on the same day; the ADR says how emails are sent, how a member's language is chosen, and which reminders go out on a schedule without an agent; local development catches emails instead of sending them

### T-084 Publish the lending rules

- status: todo
- repo: api
- depends on: T-020
- owner: implementer
- stops for: plan
- goal: one route returns the lending rules, so no client restates them
- acceptance: the values come from `loan-rules.ts`; the route is public and described in OpenAPI

---

## Phase 6 — Lending from start to finish

### T-037 Let members see only their own loans

- status: todo
- repo: api
- depends on: T-036
- owner: implementer
- stops for: plan
- goal: a signed-in member can list their own loans and nobody else's
- acceptance: the member id comes from the session, never from a request parameter the member controls; a test shows that asking for another member's loans fails

### T-043 Show a member's loans

- status: todo
- repo: web
- depends on: T-040, T-030, T-037, T-078
- owner: implementer
- stops for: boundary
- goal: a member sees their own active, overdue and returned loans, and a librarian sees those of any member
- acceptance: loading, empty and error states are all handled; overdue loans are visually distinct without relying on colour alone

### T-044 Borrow and return from the UI

- status: todo
- repo: web
- depends on: T-043, T-078
- owner: implementer
- stops for: boundary
- goal: a librarian can lend and take back a book from the web app
- acceptance: mutations run on the server; every refusal from the API shows its reason in the chosen language; the page reflects the change without a manual reload

---

## Phase 7 — Public demo

### T-046 Record what works today

- status: todo
- repo: web, api, mcp
- depends on: T-041, T-044, T-073
- owner: implementer
- stops for: none
- goal: the three readmes describe what a visitor can actually use, and link to each other and to this roadmap
- acceptance: no readme claims anything that is not built

### T-060 Deploy a public demo

- status: todo
- repo: web, api
- depends on: T-046, T-036
- owner: implementer
- stops for: decision
- goal: the API, its database and the web app run at public URLs with seeded data
- acceptance: both readmes link the demo; secrets live only in the hosting platforms; the demo has one account per role and holds only invented people; the API's public address has no path, or `API_URL` refuses one, because the web app drops the path today

---

## Phase 8 — Library assistant

### T-075 Decide what the library assistant offers

- status: todo
- repo: web, mcp
- depends on: T-073
- owner: maintainer
- stops for: decision
- goal: a recorded choice of what a librarian and a member can each ask for, and of where the assistant's tools come from
- acceptance: the ADR covers librarian prompts and reports (loans due soon, overdue reminders) and member reports (loans, suggestions), each marked in or out of scope; reminders go through the API (T-091), so email addresses stay out of the model's context; every item in scope becomes a task here, with the API routes it needs
- decision: the web assistant uses the MCP server's tools, so one set of tools serves both Claude Code and the chat. The scope and the ADR are still to be written

### T-077 Serve the MCP server over HTTP

- status: todo
- repo: mcp
- depends on: T-074
- owner: implementer
- stops for: decision
- goal: the web app can use the server's tools over Streamable HTTP, with the rights of the person who is signed in
- acceptance: stdio stays the default; over HTTP every API call carries the caller's identity and never the server's own API token (T-074), and a test shows that a member is refused a librarian's action; the ADR says who may connect and how they are authenticated; without that authentication the server listens on localhost only; the setup is checked against the documentation of the installed SDK version
- review focus: can a request over HTTP ever fall back to the server's own credential?

### T-051 Add a read-only catalogue assistant

- status: todo
- repo: web
- depends on: T-041, T-075, T-077, T-078
- owner: implementer
- stops for: boundary
- goal: a chat answers questions about the catalogue and availability through the MCP server's tools
- acceptance: tool inputs are validated; the assistant gets data only from the MCP server, called from the server side of the web app; it is offered only the tools that read data; usage is rate-limited

### T-052 Let the assistant lend and take back books

- status: todo
- repo: web
- depends on: T-051, T-044
- owner: implementer
- stops for: plan
- goal: a signed-in librarian can ask the assistant to lend or take back a book, and it acts after they confirm
- acceptance: every change waits for a confirmation that names the book and the member; identity and role come from the session, never from tool arguments; a test shows that a member cannot make the assistant lend a book; a refusal from the API reaches the user with its reason

---

## Phase 9 — Quality of the main journeys

### T-061 Add end-to-end tests for the main journeys

- status: todo
- repo: web
- depends on: T-044
- owner: implementer
- stops for: plan
- goal: browse, sign in, borrow and return are covered end to end
- acceptance: tests run in CI against a seeded API

### T-062 Review the main journeys for accessibility

- status: todo
- repo: web
- depends on: T-044
- owner: maintainer
- stops for: none
- goal: `a11y-reviewer` walks every main journey by keyboard and screen reader
- acceptance: findings are fixed or recorded as known issues

---

## Later

Ideas with a place, not tasks yet. Each gets the full format when its turn
comes.

- **T-033 Reservations** (`api`) — members queue for a book that is on loan, and
  borrowing respects the queue. The hard part is the race between a return, the
  first person in the queue and a walk-up borrow. When a copy comes back, the
  first person is told that it waits for them.
- **T-045 Reservations in the web app** (`web`) — join and leave a queue and see
  your position.
- **T-076 Reservations through the MCP tools** (`mcp`) — the API decides the
  order; an agent only passes requests on.
- **T-050 Reservation requests through a state graph** (`web`) — a LangGraph
  workflow reads a request in plain language and pauses for confirmation before
  any write. The member comes from the session, never from the message.
- **T-095 Accounts for members** (`api`, `web`) — a librarian gives an existing
  member an account, and the member sets the password through an emailed link. The
  same link resets a forgotten password.
- **T-096 Administrator role** (`api`, `web`) — creates and disables accounts, and
  has no other rights beyond a librarian's.
- **T-034 Renewals** (`api`) — two per loan, refused when the loan is overdue or
  someone else is waiting.
- **T-035 Fines** (`api`) — charged on late returns, stored as integer minor
  units.
- **T-087 Withdraw a copy** (`api`) — a lost or damaged copy can no longer be lent
  and keeps its loan history.
- **T-013 Checks after every agent edit** (`web`, `api`, `mcp`) — a hook runs each
  repository's own checks when `implementer` changes files.
- **T-100 Trace a request across the services** (`web`, `api`, `mcp`) — one trace,
  collected with OpenTelemetry, shows how long a request spends in the web app, the
  API, the database and the assistant's tools. Worth doing once the demo is public
  (T-060). Traces hold no names, email addresses or tokens.
- **T-101 Show one book on its own page** (`web`) — a page with the book's copies and when
  the next one is due. The page checks that the id in the URL is a UUID and shows "not
  found" otherwise, because `getBook` trusts its caller.
