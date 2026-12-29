import { z } from 'zod'
import { request } from './request'
import { API_PATHS } from './paths'

const BookSchema = z.object({
  id: z.uuid(),
  isbn: z.string(),
  title: z.string(),
  author: z.string(),
  publishedYear: z.number().nullable(),
  createdAt: z.iso.datetime(),
  availableCopies: z.number(),
  totalCopies: z.number(),
  overdueCopies: z.number(),
  nextDueAt: z.iso.datetime().nullable(),
})

export type Book = z.infer<typeof BookSchema>

const BookListSchema = z.object({
  items: z.array(BookSchema),
  page: z.number(),
  total: z.number(),
  limit: z.number(),
})

export type BookList = z.infer<typeof BookListSchema>

export type BookQuery = {
  search?: string
  sort?: 'title' | 'author' | 'publishedYear'
  order?: 'asc' | 'desc'
  page?: number
  limit?: number
}

export function getBook(id: string) {
  const path = `${API_PATHS.books}/${encodeURIComponent(id)}`
  return request(path, BookSchema)
}

export function listBooks(query: BookQuery = {}) {
  const params = new URLSearchParams()
  if (query.search?.trim()) params.set('search', query.search.trim())
  if (query.sort) params.set('sort', query.sort)
  if (query.order) params.set('order', query.order)
  if (query.page !== undefined) params.set('page', query.page.toString())
  if (query.limit !== undefined) params.set('limit', query.limit.toString())

  const path = params.size > 0 ? `${API_PATHS.books}?${params}` : API_PATHS.books
  return request(path, BookListSchema)
}
