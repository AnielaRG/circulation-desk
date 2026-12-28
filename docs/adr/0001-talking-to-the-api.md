# 1. How the web app talks to the API

- Status: accepted
- Date: 2026-12-28
- Task: T-022

## Context

The web app has no data of its own. Everything it shows comes from
`circulation-desk-api`, which also decides what is allowed. The first screens, a
public catalogue with search and sort, need two routes.

The API describes its routes in OpenAPI, but not the shape of its responses. Both
apps start on port 3000 by default, so they cannot run together as they are.

## Decision

- **The client is written by hand**, one function for each route the app uses.
- **Every response is checked with Zod** before the app uses it, and the TypeScript
  types come from the same schemas. A response of another shape is an error, not
  an `undefined` on the page.
- **Requests to the API run only on the server.** Pages read data in Server
  Components, and changes go through Server Actions. The browser talks to Next.js
  and never to the API.
- **Search, sort and page live in the URL.** A change of the URL renders the list
  again on the server, and the API does the filtering.
- **The base URL comes from an environment variable** that is checked at startup
  and never sent to the browser.
- **The web app runs on port 3001** in development. The API stays on 3000, where
  the MCP server expects it.
- **The catalogue is not cached**, because it shows how many copies are free now.

What a person sees when a request fails:

| What happened                              | What the page shows                                           |
| ------------------------------------------ | ------------------------------------------------------------- |
| A code the app knows                       | A sentence in their language, built from the code and details |
| A book that does not exist                 | The not-found page                                            |
| A code the app does not know               | A general sentence in their language                          |
| The API is down or sent an unexpected body | An error page with a way to try again                         |

The English `message` of the API is never shown.

## Consequences

- The address of the API and, later, the credentials of a person stay on the
  server, and the API needs no CORS.
- Search and sort work without JavaScript, survive a reload and can be shared as a
  link.
- Every search passes through two servers, which is slower than a request straight
  from the browser.
- An open page does not update by itself. The API checks every loan again, so an
  old number on the page cannot cause a wrong loan.
- When the API changes a response, its schema here has to be changed by hand. Until
  then the page shows an error instead of wrong data.

## When to revisit

- **Types generated from OpenAPI**, for example with `openapi-typescript`, when the
  app uses more than about ten routes, or when a changed response has broken it
  more than once. The API has to describe its responses first. Generated types
  would replace the hand-written ones, but not the check at run time.
- **Requests from the browser**, when a screen has to change without a new page,
  such as live updates or suggestions while typing.
- **Caching**, for data that rarely changes, such as the lending rules, or when the
  catalogue becomes noticeably slow.

## Alternatives not taken

- **Generated types only.** They match the description of the API, but disappear when
  the app runs, so an unexpected response would go unnoticed.
- **A generated client with schemas.** The least code to write for a large API, but a
  lot of generated code in the repository for two routes.
- **Requests from the browser with a client cache.** Faster changes on a page that is
  already open, but the API would have to accept other origins and the credentials
  would be harder to keep away from JavaScript.
