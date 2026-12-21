import type { Context } from '@netlify/functions'
import { drizzle } from 'drizzle-orm/netlify-db'
import { and, eq } from 'drizzle-orm'
import { libraries } from '../../db/schema.js'
import { librarySchema } from '../../src/model.js'

export default async function library(request: Request, context: Context) {
  const db = drizzle({ schema: { libraries } })
  const owner = context.cookies.get('game_library')
  if (request.method === 'GET') {
    if (!owner) {
      context.cookies.set({ name: 'game_library', value: crypto.randomUUID(), path: '/', httpOnly: true,
        sameSite: 'Lax', secure: new URL(request.url).protocol === 'https:', maxAge: 31536000 })
      return Response.json({ version: 0 })
    }
    const [record] = await db.select({ library: libraries.library, version: libraries.version })
      .from(libraries).where(eq(libraries.owner, owner))
    return Response.json(record ?? { version: 0 })
  }
  if (request.method !== 'PUT') return new Response(null, { status: 405 })
  if (!owner || request.headers.get('content-type') !== 'application/json') return new Response(null, { status: 403 })
  const body = await request.text()
  if (body.length > 700000) return new Response(null, { status: 413 })
  const data = JSON.parse(body)
  const result = librarySchema.safeParse(data.library)
  if (!result.success || !Number.isSafeInteger(data.version)) return new Response(null, { status: 400 })
  const [record] = data.version === 0
    ? await db.insert(libraries).values({ owner, library: result.data }).onConflictDoNothing().returning({ version: libraries.version })
    : await db.update(libraries).set({ library: result.data, version: data.version + 1 })
      .where(and(eq(libraries.owner, owner), eq(libraries.version, data.version))).returning({ version: libraries.version })
  return record ? Response.json(record) : new Response(null, { status: 409 })
}

export const config = { path: '/api/library' }
