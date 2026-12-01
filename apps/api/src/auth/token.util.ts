import { ForbiddenException } from '@nestjs/common';
import { createHash } from 'node:crypto';

export function hashActivationToken(token: string): string {
  if (!/^[a-f0-9]{64}$/.test(token)) {
    throw new ForbiddenException(
      'El enlace de activación no es válido o ya venció.',
    );
  }
  return createHash('sha256').update(token).digest('hex');
}
