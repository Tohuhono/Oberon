import { resolve } from "path"

import { PGlite } from "@electric-sql/pglite"
import { PGLiteSocketServer } from "@electric-sql/pglite-socket"
import { drizzle } from "drizzle-orm/node-postgres"
import { Pool } from "pg"

import { migrate } from "../adapter"

const migrationsFolder = resolve(import.meta.dirname, "../db/migrations")

export async function setup({
  provide,
}: {
  provide: (key: "pgsqlConnectionString", value: string) => void
}) {
  const client = new PGlite()
  const server = new PGLiteSocketServer({ db: client, port: 0 })
  let pool: Pool | undefined

  const teardown = async () => {
    await server.stop()
    await client.close()
  }

  try {
    await server.start()
    const connectionString = `postgresql://postgres@${server.getServerConn()}/postgres`
    pool = new Pool({ connectionString, max: 1 })
    const db = drizzle({ client: pool })
    await migrate(db, { migrationsFolder })
    await pool.end()
    pool = undefined

    provide("pgsqlConnectionString", connectionString)
    return teardown
  } catch (error) {
    await pool?.end()
    await teardown()
    throw error
  }
}
