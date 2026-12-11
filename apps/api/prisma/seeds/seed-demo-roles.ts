import { config } from 'dotenv';
import { join } from 'node:path';
import * as bcrypt from 'bcryptjs';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

import { BCRYPT_ROUNDS } from '../../src/auth/auth.constants';

config({ path: join(process.cwd(), 'prisma', '.env') });

if (process.env.DB_TARGET !== 'local') {
  throw new Error(
    'Este seeder solo se puede ejecutar con DB_TARGET=local para proteger bases remotas.',
  );
}

const connectionString = process.env.DATABASE_URL_LOCAL;
if (!connectionString) {
  throw new Error('DATABASE_URL_LOCAL no está definida.');
}

const prisma = new PrismaClient({
  adapter: new PrismaPg({ connectionString }),
});

const demoAccounts = [
  { cedula: '10000000', roleName: 'Estudiante' },
  { cedula: '20000000', roleName: 'Profesor' },
  { cedula: '30000000', roleName: 'Administrador' },
] as const;

async function main() {
  const passwordHash = await bcrypt.hash('zitzkira', BCRYPT_ROUNDS);

  await prisma.$transaction(async (tx) => {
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
  });

  console.log('Cuentas locales configuradas:');
  for (const { cedula, roleName } of demoAccounts) {
    console.log(`- Cédula ${cedula}: rol ${roleName}`);
  }
}

main()
  .catch((error: unknown) => {
    console.error('Error configurando las cuentas locales:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
