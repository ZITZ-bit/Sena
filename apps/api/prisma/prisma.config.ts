import { config } from "dotenv";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig } from "prisma/config";

config({ path: join(dirname(fileURLToPath(import.meta.url)), ".env") });

// Sin valor por defecto a propósito: un comando de migración nunca debe
// apuntar a una base remota por accidente.
const dbTarget = process.env.DB_TARGET;

if (dbTarget !== "local" && dbTarget !== "neon") {
  throw new Error(
    'DB_TARGET debe ser "local" o "neon" para ejecutar comandos de Prisma. ' +
      "Configúralo explícitamente antes de migrar.",
  );
}

const datasourceUrl =
  dbTarget === "local"
    ? process.env.DATABASE_URL_LOCAL
    : process.env.DATABASE_URL;

if (!datasourceUrl) {
  throw new Error(
    dbTarget === "local"
      ? "DB_TARGET=local requiere DATABASE_URL_LOCAL."
      : "DB_TARGET=neon requiere DATABASE_URL.",
  );
}

export default defineConfig({
  schema: "./schema.prisma",
  datasource: {
    url: datasourceUrl,
  },
  migrations: {
    path: "./migrations",
  },
});
