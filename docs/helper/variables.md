# Desarrollo local

DB_TARGET = local
DATABASE_URL_LOCAL = <URL de PostgreSQL local>
JWT_SECRET = <clave aleatoria generada con openssl rand -base64 32>

La API local carga estas variables desde `apps/api/prisma/.env`. No reutilices
la clave local en producción; configura `JWT_SECRET` directamente en Render.

# Vercel

NEXT_PUBLIC_API_URL = https://sena-db3l.onrender.com

# Render

DB_TARGET = neon
NODE_ENV = production

FRONTEND_URL = https://sena-web.vercel.app
ADMIN_URL = https://sena-kappa-steel.vercel.app
STUDENT_APP_URL = https://sena-kappa-steel.vercel.app/estudiante

DATABASE_URL = <configurada en Render / Neon; no escribir el valor en el repositorio>

Build Command = apps/api/ $ npm install; npm run build
Start Command = apps/api/ $ node dist/main.js