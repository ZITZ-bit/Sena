import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';

import { AuthService } from './auth.service';
import { IS_PUBLIC_KEY } from './public.decorator';
import { JWT_COOKIE, JwtPayload, parseCookies } from './auth.constants';

@Injectable()
export class JwtAuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly authService: AuthService,
  ) {}

  canActivate(context: ExecutionContext): boolean {
    const isPublic = this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) {
      return true;
    }

    const request = context.switchToHttp().getRequest<Request>();
    const token = parseCookies(request.headers.cookie)[JWT_COOKIE];
    if (!token) {
      throw new UnauthorizedException('No autenticado.');
    }

    (request as Request & { user?: JwtPayload }).user =
      this.authService.verifyToken(token);
    return true;
  }
}
