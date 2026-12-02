import "server-cli-only"

export { migrate } from "drizzle-orm/node-postgres/migrator"

export { getDatabaseAdapter } from "./db/database-adapter"
export { getAuthAdapter } from "./db/auth-adapter"
