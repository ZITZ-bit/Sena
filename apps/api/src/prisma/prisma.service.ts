import { config } from 'dotenv';
import { join } from 'node:path';

import { Injectable, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const envPath = join(__dirname, '..', '..', 'prisma', '.env');
config({ path: envPath });

@Injectable()
export class PrismaService
  extends PrismaClient
  implements OnModuleInit, OnModuleDestroy
{
  constructor() {
    const dbTarget = process.env.DB_TARGET || 'neon';
    const connectionString =
      dbTarget === 'local'
        ? process.env.DATABASE_URL_LOCAL
        : process.env.DATABASE_URL;

    if (typeof connectionString !== 'string' || connectionString.length === 0) {
      throw new Error(
        'DATABASE_URL no está definida o no es una cadena válida',
      );
    }

    const adapter = new PrismaPg(
      {
        connectionString,
        max: 5,
        idleTimeoutMillis: 30_000,
        connectionTimeoutMillis: 10_000,
        keepAlive: true,
        keepAliveInitialDelayMillis: 30_000,
      },
      {
        onPoolError: (err) => {
          console.error('[Prisma] Pool error:', err.message);
        },
        onConnectionError: (err) => {
          console.error('[Prisma] Connection error:', err.message);
        },
      },
    );

    super({
      adapter,
    });
  }

  private isConnectionError(err: unknown): boolean {
    const message = err instanceof Error ? err.message : '';
    const code =
      err instanceof Error && 'code' in err
        ? (err as { code?: string }).code
        : undefined;
    return (
      code === 'P1017' ||
      message.includes('ConnectionClosed') ||
      message.includes('Connection terminated') ||
      message.includes('ECONNRESET') ||
      message.includes('timeout') ||
      message.includes('connection timeout')
    );
  }

  async withRetry<T>(fn: () => Promise<T>, maxRetries = 3): Promise<T> {
    let lastError: unknown;
    for (let attempt = 1; attempt <= maxRetries; attempt++) {
      try {
        return await fn();
      } catch (err) {
        lastError = err;
        if (!this.isConnectionError(err)) {
          throw err;
        }
        if (attempt === maxRetries) {
          break;
        }
        const waitMs = Math.min(1000 * 2 ** attempt, 10_000);
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }
    }
    throw lastError;
  }

  async onModuleInit() {
    let lastError: unknown;
    for (let attempt = 1; attempt <= 5; attempt++) {
      try {
        await this.$connect();
        return;
      } catch (err) {
        lastError = err;
        const waitMs = Math.min(1000 * 2 ** attempt, 10_000);
        await new Promise((resolve) => setTimeout(resolve, waitMs));
      }
    }
    throw lastError;
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
