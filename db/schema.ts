import { pgTable, uuid, jsonb, integer } from 'drizzle-orm/pg-core'

export const libraries = pgTable('libraries', {
  owner: uuid().primaryKey(),
  version: integer().notNull().default(1),
  library: jsonb().notNull(),
})
