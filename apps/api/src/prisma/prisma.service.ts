import { config } from 'dotenv';
import { join } from 'node:path';

import {
  Injectable,
  Logger,
  OnModuleDestroy,
  OnModuleInit,
} from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const envPath = join(__dirname, '..', '..', 'prisma', '.env');
config({ path: envPath });

const logger = new Logger('PrismaService');

@Injectable()
export class PrismaService implements OnModuleInit, OnModuleDestroy {
  private primaryClient: PrismaClient;
  private fallbackClient: PrismaClient | null = null;
  private activeClient: PrismaClient;
  private isPrimaryActive = true;
  private failoverAttempts = 0;
  private lastFailoverTime = 0;
  private recoveryInterval: NodeJS.Timeout | null = null;

  constructor() {
    const isDev = process.env.NODE_ENV === 'development';

    let primaryUrl: string;
    let fallbackUrl: string | null = null;

    if (isDev) {
      // Desarrollo: principal = local (DATABASE_URL), fallback = Neon (DATABASE_FALLBACK_URL)
      primaryUrl = (process.env.DATABASE_URL ||
        process.env.DATABASE_URL_LOCAL) as string;
      fallbackUrl = process.env.DATABASE_FALLBACK_URL ?? null;
    } else {
      // Producción: principal = Neon (DATABASE_URL), fallback = endpoint alternativo (DATABASE_FALLBACK_URL)
      primaryUrl = process.env.DATABASE_URL as string;
      fallbackUrl = process.env.DATABASE_FALLBACK_URL ?? null;
    }

    if (!primaryUrl || typeof primaryUrl !== 'string') {
      throw new Error(
        'DATABASE_URL no está definida o no es una cadena válida',
      );
    }

    this.primaryClient = this.createClient(primaryUrl, 'principal');

    if (fallbackUrl && fallbackUrl !== primaryUrl) {
      this.fallbackClient = this.createClient(fallbackUrl, 'fallback');
      logger.log(
        `Base de datos fallback configurada (${this.sanitizeUrl(fallbackUrl)})`,
      );
    } else {
      logger.warn(
        'No se configuró DATABASE_FALLBACK_URL. Sin failover disponible.',
      );
    }

    this.activeClient = this.primaryClient;
  }

  private createClient(connectionString: string, label: string): PrismaClient {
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
          logger.error(`[Prisma:${label}] Pool error: ${err.message}`);
        },
        onConnectionError: (err) => {
          logger.error(`[Prisma:${label}] Connection error: ${err.message}`);
        },
      },
    );

    return new PrismaClient({ adapter });
  }

  /**
   * Devuelve true si el error es de conexión (reintentable), no de credenciales ni lógica de negocio.
   */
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
      message.includes('ECONNREFUSED') ||
      message.includes('ETIMEDOUT') ||
      message.includes('timeout') ||
      message.includes('connection timeout')
    );
  }

  /**
   * Ejecuta una operación con failover automático. Solo reintenta en errores de conexión.
   * Nunca hace failover ante errores de credenciales, validación o lógica de negocio.
   */
  async withFailover<T>(fn: (client: PrismaClient) => Promise<T>): Promise<T> {
    const client = this.activeClient;

    try {
      return await fn(client);
    } catch (err) {
      if (!this.isConnectionError(err)) {
        throw err;
      }

      const label = this.getActiveLabel();
      logger.error(
        `[Prisma] Error de conexión en ${label}: ${this.sanitizeError(err)}`,
      );

      // Si ya estamos en fallback y falla, no hay más opciones
      if (!this.isPrimaryActive) {
        throw err;
      }

      // Intentar failover al fallback
      if (this.fallbackClient) {
        const now = Date.now();
        // Evitar failover excesivo (máximo 1 cada 10s)
        if (now - this.lastFailoverTime < 10_000) {
          logger.warn('[Prisma] Failover omitido: intento reciente.');
          throw err;
        }

        try {
          logger.log(
            '[Prisma] Intentando failover a base de datos de fallback...',
          );
          await this.fallbackClient.$connect();
          this.activeClient = this.fallbackClient;
          this.isPrimaryActive = false;
          this.failoverAttempts++;
          this.lastFailoverTime = now;
          logger.log(
            '[Prisma] Failover establecido: usando base de datos de fallback.',
          );
          return await fn(this.fallbackClient);
        } catch (fallbackErr) {
          logger.error(
            `[Prisma] Fallback también falló: ${this.sanitizeError(fallbackErr)}`,
          );
          throw fallbackErr;
        }
      }

      throw err;
    }
  }

  /**
   * Intenta recuperar la conexión principal. Solo se llama si estamos en fallback.
   * Máximo 1 intento cada 30 segundos.
   */
  async tryRecoverPrimary(): Promise<boolean> {
    if (this.isPrimaryActive) {
      return true;
    }
    if (!this.primaryClient) {
      return false;
    }

    const now = Date.now();
    if (now - this.lastFailoverTime < 30_000) {
      return false;
    }

    try {
      logger.log('[Prisma] Intentando recuperar base de datos principal...');
      await this.primaryClient.$connect();
      this.activeClient = this.primaryClient;
      this.isPrimaryActive = true;
      this.lastFailoverTime = now;
      logger.log('[Prisma] Base de datos principal recuperada.');
      return true;
    } catch (err) {
      logger.error(
        `[Prisma] Recuperación principal falló: ${this.sanitizeError(err)}`,
      );
      this.lastFailoverTime = now;
      return false;
    }
  }

  private getActiveLabel(): string {
    return this.isPrimaryActive ? 'principal' : 'fallback';
  }

  private sanitizeError(err: unknown): string {
    if (err instanceof Error) {
      return err.message.replace(
        /postgresql:\/\/[^:@]+:[^@]+@/,
        'postgresql://***:***@',
      );
    }
    return String(err);
  }

  private sanitizeUrl(url: string): string {
    try {
      const u = new URL(url);
      u.password = '***';
      u.host = u.hostname + ':***';
      return u.toString();
    } catch {
      return '[URL no válida]';
    }
  }

  /* ============================
     DELEGACIÓN A PrismaClient activo
     ============================ */

  async $connect(): Promise<void> {
    return this.activeClient.$connect();
  }

  async $disconnect(): Promise<void> {
    return this.activeClient.$disconnect();
  }

  async $queryRaw(
    strings: TemplateStringsArray,
    ...values: unknown[]
  ): Promise<unknown> {
    return this.activeClient.$queryRaw(strings, ...values);
  }

  async $executeRaw(
    strings: TemplateStringsArray,
    ...values: unknown[]
  ): Promise<number> {
    return this.activeClient.$executeRaw(strings, ...values);
  }

  $transaction<T>(fn: (tx: any) => Promise<T>): Promise<T> {
    // Sin failover dentro de transacciones: consistencia primero
    return this.activeClient.$transaction(fn as any) as unknown as Promise<T>;
  }

  // Getters de modelos — delegan al cliente activo
  get usuarios() {
    return this.activeClient.usuarios;
  }
  get roles() {
    return this.activeClient.roles;
  }
  get carreras() {
    return this.activeClient.carreras;
  }
  get estudiantes() {
    return this.activeClient.estudiantes;
  }
  get materias() {
    return this.activeClient.materias;
  }
  get secciones() {
    return this.activeClient.secciones;
  }
  get semestres() {
    return this.activeClient.semestres;
  }
  get usuario_roles() {
    return this.activeClient.usuario_roles;
  }
  get activation_tokens() {
    return this.activeClient.activation_tokens;
  }
  get asignacion_profesor() {
    return this.activeClient.asignacion_profesor;
  }
  get profesores() {
    return this.activeClient.profesores;
  }

  async onModuleInit() {
    // Intentar conectar a la principal
    try {
      await this.primaryClient.$connect();
      logger.log(
        `[Prisma] Conectado a base de datos principal (${process.env.NODE_ENV})`,
      );
    } catch (err) {
      logger.error(
        `[Prisma] Fallo conexión principal: ${this.sanitizeError(err)}`,
      );

      // Intentar fallback
      if (this.fallbackClient) {
        try {
          await this.fallbackClient.$connect();
          this.activeClient = this.fallbackClient;
          this.isPrimaryActive = false;
          logger.log('[Prisma] Conectado a base de datos de fallback.');
        } catch (fallbackErr) {
          logger.error(
            `[Prisma] Fallback también falló: ${this.sanitizeError(fallbackErr)}`,
          );
          throw fallbackErr;
        }
      } else {
        throw err;
      }
    }

    // Iniciar verificación periódica de recuperación de la principal
    this.recoveryInterval = setInterval(() => {
      void this.tryRecoverPrimary();
    }, 30_000);

    // Refuerzo: intentar recuperación inmediatamente si empezamos en fallback
    if (!this.isPrimaryActive) {
      void this.tryRecoverPrimary();
    }
  }

  async onModuleDestroy() {
    if (this.recoveryInterval) {
      clearInterval(this.recoveryInterval);
      this.recoveryInterval = null;
    }
    await this.activeClient.$disconnect();
    if (this.fallbackClient && this.fallbackClient !== this.activeClient) {
      await this.fallbackClient.$disconnect();
    }
  }
}
