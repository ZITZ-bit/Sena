import { config } from 'dotenv';
import { join } from 'node:path';
import * as bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

import { BCRYPT_ROUNDS } from '../../src/auth/auth.constants';

config({ path: join(process.cwd(), 'prisma', '.env') });

const seedTarget = process.env.DB_TARGET;
if (seedTarget !== 'local' && seedTarget !== 'neon') {
  throw new Error('DB_TARGET debe ser local o neon para ejecutar este seeder.');
}

const connectionString =
  seedTarget === 'local'
    ? process.env.DATABASE_URL_LOCAL
    : process.env.DATABASE_URL;
const configuredPassword = process.env.SEED_DEMO_PASSWORD;
if (!connectionString) {
  throw new Error(
    seedTarget === 'local'
      ? 'DATABASE_URL_LOCAL no está definida.'
      : 'DATABASE_URL no está definida.',
  );
}
if (!configuredPassword) {
  throw new Error('SEED_DEMO_PASSWORD debe configurarse fuera del código.');
}
const seedPassword: string = configuredPassword;

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

const demoAccounts = [
  { cedula: '10000000', roleName: 'Estudiante' },
  { cedula: '20000000', roleName: 'Profesor' },
  { cedula: '30000000', roleName: 'Administrador' },
] as const;

async function main() {
  const passwordHash = await bcrypt.hash(seedPassword, BCRYPT_ROUNDS);

  await prisma.$transaction(
    async (tx) => {
      for (const account of demoAccounts) {
        const role = await tx.roles.upsert({
          where: { nombre: account.roleName },
          update: {},
          create: {
            nombre: account.roleName,
            descripcion: `Rol de ${account.roleName.toLowerCase()} del sistema`,
          },
        });

        const user = await tx.usuarios.upsert({
          where: { cedula: account.cedula },
          update: {
            password: passwordHash,
            estado: true,
          },
          create: {
            cedula: account.cedula,
            password: passwordHash,
            estado: true,
          },
        });

        await tx.usuario_roles.upsert({
          where: {
            usuario_id_rol_id: {
              usuario_id: user.id,
              rol_id: role.id,
            },
          },
          update: {},
          create: {
            usuario_id: user.id,
            rol_id: role.id,
          },
        });
      }
    },
    { maxWait: 30_000, timeout: 60_000 },
  );

  console.log(`Cuentas configuradas en ${seedTarget}:`);
  for (const { cedula, roleName } of demoAccounts) {
    console.log(`- Cédula ${cedula}: rol ${roleName}`);
  }
}

main()
  .catch((error: unknown) => {
    console.error(`Error configurando las cuentas en ${seedTarget}:`, error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
