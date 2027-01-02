import { delay, http, HttpResponse, type JsonBodyType } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { z } from 'zod'

import { getBook, listBooks } from './books'
import { ApiRefusedError, ApiUnavailableError } from './errors'

const API_URL = 'http://api.test'

const book = {
  id: '3f8a1c52-9d4e-4b7a-8c21-5e6f7a8b9c0d',
  isbn: '9780140449136',
  title: 'The Odyssey',
  author: 'Homer',
  publishedYear: 1996,
  createdAt: '2026-01-15T10:00:00.000Z',
  availableCopies: 0,
  totalCopies: 2,
  overdueCopies: 1,
  nextDueAt: '2026-02-01T10:00:00.000Z',
}

const bookList = { items: [book], page: 1, total: 1, limit: 20 }

const server = setupServer()

// The "error" strategy only fails the fetch, which the client turns into
// ApiUnavailableError, so a test expecting that error would still pass.
const unhandled: string[] = []
server.events.on('request:unhandled', ({ request }) => {
  unhandled.push(`${request.method} ${request.url}`)
})

beforeAll(() => {
  server.listen({ onUnhandledFrame: 'error' })
})

beforeEach(() => {
  vi.stubEnv('API_URL', API_URL)
})

afterEach(() => {
  server.resetHandlers()
  vi.unstubAllEnvs()
  vi.restoreAllMocks()
  expect(unhandled.splice(0)).toEqual([])
})

afterAll(() => {
  server.close()
})

function respondWith(body: JsonBodyType, status = 200) {
  server.use(http.get(`${API_URL}/*`, () => HttpResponse.json(body, { status })))
}

function captureRequests(body: JsonBodyType) {
  const urls: URL[] = []
  server.use(
    http.get(`${API_URL}/*`, ({ request }) => {
      urls.push(new URL(request.url))
      return HttpResponse.json(body)
    }),
  )
  return urls
}

function unavailable(path: string, cause: unknown) {
  return {
    constructor: ApiUnavailableError,
    message: expect.stringContaining(`path: ${path}`),
    cause,
  }
}

describe('request URL', () => {
  it('sends every parameter once, keeping Polish letters, spaces and &', async () => {
    const urls = captureRequests(bookList)

    await listBooks({
      search: 'Zażółć gęślą & jaźń',
      sort: 'publishedYear',
      order: 'desc',
      page: 2,
      limit: 50,
    })

    expect(urls.map((url) => [url.pathname, [...url.searchParams]])).toEqual([
      [
        '/books',
        [
          ['search', 'Zażółć gęślą & jaźń'],
          ['sort', 'publishedYear'],
          ['order', 'desc'],
          ['page', '2'],
          ['limit', '50'],
        ],
      ],
    ])
  })

  it('sends no query string without parameters', async () => {
    const urls = captureRequests(bookList)

    await listBooks()

    expect(urls.map((url) => url.href)).toEqual([`${API_URL}/books`])
  })

  it('leaves out a blank search', async () => {
    const urls = captureRequests(bookList)

    await listBooks({ search: '   ' })

    expect(urls.map((url) => url.href)).toEqual([`${API_URL}/books`])
  })

  it('asks for an uncached response', async () => {
    const headers: (string | null)[] = []
    server.use(
      http.get(`${API_URL}/*`, ({ request }) => {
        headers.push(request.headers.get('cache-control'))
        return HttpResponse.json(book)
      }),
    )

    await getBook(book.id)

    // MSW does not see the cache option, but Node's fetch sends this header for no-store.
    expect(headers).toEqual(['no-cache'])
  })

  it('encodes an id in the path', async () => {
    const urls = captureRequests(book)

    await getBook('a b/c?d#e')

    expect(urls.map((url) => url.href)).toEqual([`${API_URL}/books/a%20b%2Fc%3Fd%23e`])
  })
})

describe('valid responses', () => {
  it('returns a list of books', async () => {
    respondWith(bookList)

    await expect(listBooks()).resolves.toEqual(bookList)
  })

  it('returns a book', async () => {
    respondWith(book)

    await expect(getBook(book.id)).resolves.toEqual(book)
  })

  it('accepts a null publishedYear and nextDueAt', async () => {
    const sparse = { ...book, publishedYear: null, nextDueAt: null }
    respondWith(sparse)

    await expect(getBook(book.id)).resolves.toEqual(sparse)
  })

  it('drops an unknown extra field', async () => {
    respondWith({ ...book, shelf: 'A3' })

    await expect(getBook(book.id)).resolves.toStrictEqual(book)
  })
})

describe('refused requests', () => {
  it.each([
    [400, 'validation_failed', { fields: [{ field: 'limit' }] }],
    [404, 'book_not_found', { bookId: book.id }],
    [409, 'loan_limit_reached', { limit: 3 }],
    [409, 'code_the_app_does_not_know', {}],
  ])('keeps status, code and details of %i %s', async (status, errorCode, details) => {
    respondWith({ statusCode: status, message: 'Refused', errorCode, details }, status)

    await expect(getBook(book.id)).rejects.toMatchObject({
      constructor: ApiRefusedError,
      status,
      code: errorCode,
      details,
    })
  })
})

describe('unavailable API', () => {
  const path = `/books/${book.id}`

  it('reports a network error', async () => {
    server.use(http.get(`${API_URL}/*`, () => HttpResponse.error()))

    await expect(getBook(book.id)).rejects.toMatchObject(unavailable(path, expect.any(TypeError)))
  })

  it('reports a timeout', async () => {
    // Fake timers do not reach AbortSignal.timeout, so the wait itself is shortened.
    const realTimeout = AbortSignal.timeout.bind(AbortSignal)
    const timeout = vi.spyOn(AbortSignal, 'timeout').mockImplementation(() => realTimeout(20))
    server.use(
      http.get(`${API_URL}/*`, async () => {
        await delay('infinite')
      }),
    )

    await expect(getBook(book.id)).rejects.toMatchObject(
      unavailable(path, expect.objectContaining({ name: 'TimeoutError' })),
    )
    expect(timeout).toHaveBeenCalledWith(5000)
  })

  it('reports a 500', async () => {
    const body = { statusCode: 500, message: 'Internal server error' }
    respondWith(body, 500)

    await expect(getBook(book.id)).rejects.toMatchObject(unavailable(path, body))
  })

  it('reports an HTML 502', async () => {
    server.use(
      http.get(`${API_URL}/*`, () => HttpResponse.html('<h1>Bad Gateway</h1>', { status: 502 })),
    )

    await expect(getBook(book.id)).rejects.toMatchObject(unavailable(path, expect.any(SyntaxError)))
  })

  it('reports a 404 without a code', async () => {
    respondWith({ statusCode: 404, message: 'Not Found' }, 404)

    await expect(getBook(book.id)).rejects.toMatchObject(unavailable(path, expect.any(z.ZodError)))
  })

  it('reports a body of the wrong shape', async () => {
    respondWith({ ...book, totalCopies: '2' })

    await expect(getBook(book.id)).rejects.toMatchObject(unavailable(path, expect.any(z.ZodError)))
  })
})
