import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Response } from 'express';
import * as bcrypt from 'bcryptjs';
import * as jwt from 'jsonwebtoken';

import { UsuariosService } from '../usuarios/usuarios.service';
import { RolesService } from '../roles/roles.service';
import { PrismaService } from '../prisma/prisma.service';

import { ActivateAccountDto } from './dto/activate-account.dto';
import { LoginDto } from './dto/login.dto';
import {
  BCRYPT_ROUNDS,
  JWT_COOKIE,
  JWT_EXPIRES_IN,
  JwtPayload,
  getJwtSecret,
  isProduction,
} from './auth.constants';
import { hashActivationToken } from './token.util';

@Injectable()
export class AuthService {
  constructor(
    private readonly usuariosService: UsuariosService,
    private readonly rolesService: RolesService,
    private readonly prisma: PrismaService,
  ) {}

  async login(loginDto: LoginDto, res: Response) {
    const usuario = await this.usuariosService.findByCedula(loginDto.cedula);

    if (!usuario) {
      throw new UnauthorizedException('Cédula o contraseña incorrecta.');
    }

    if (!usuario.estado) {
      throw new UnauthorizedException(
        'Debes activar tu cuenta desde el enlace enviado a tu correo.',
      );
    }

    const stored = usuario.password;
    const hashed = this.isBcryptHash(stored);

    let valid: boolean;
    if (hashed) {
      valid = await bcrypt.compare(loginDto.password, stored);
    } else {
      // Compatibilidad no destructiva: cuentas legadas en texto plano.
      valid = stored === loginDto.password;
    }

    if (!valid) {
      throw new UnauthorizedException('Cédula o contraseña incorrecta.');
    }

    // Actualización transparente a bcrypt tras un inicio de sesión válido.
    if (!hashed) {
      const upgraded = await bcrypt.hash(loginDto.password, BCRYPT_ROUNDS);
      await this.prisma.usuarios.update({
        where: { id: usuario.id },
        data: { password: upgraded },
      });
    }

    const roles = await this.rolesService.getUserRoles(usuario.id);
    const roleNames = roles.map((r) => r.roles.nombre);

    const token = this.signToken(usuario.id, usuario.cedula, roleNames);

    res.cookie(JWT_COOKIE, token, {
      httpOnly: true,
      secure: isProduction(),
      sameSite: isProduction() ? 'none' : 'lax',
      path: '/',
      maxAge: 24 * 60 * 60 * 1000,
    });

    return {
      message: 'Inicio de sesión exitoso.',
      usuario: {
        id: usuario.id,
        nombre: usuario.nombre,
        cedula: usuario.cedula,
        estado: usuario.estado,
        roles: roleNames,
      },
    };
  }

  logout(res: Response) {
    res.clearCookie(JWT_COOKIE, {
      httpOnly: true,
      secure: isProduction(),
      sameSite: isProduction() ? 'none' : 'lax',
      path: '/',
    });
    return { message: 'Sesión cerrada.' };
  }

  async me(userId: number) {
    const usuario = await this.usuariosService.findOne(userId);
    const roles = await this.rolesService.getUserRoles(usuario.id);

    return {
      usuario: {
        id: usuario.id,
        nombre: usuario.nombre,
        cedula: usuario.cedula,
        estado: usuario.estado,
        roles: roles.map((r) => r.roles.nombre),
      },
    };
  }

  verifyToken(token: string): JwtPayload {
    try {
      const decoded = jwt.verify(token, getJwtSecret());
      if (typeof decoded === 'string') {
        throw new UnauthorizedException('Sesión inválida o expirada.');
      }
      return decoded as unknown as JwtPayload;
    } catch {
      throw new UnauthorizedException('Sesión inválida o expirada.');
    }
  }

  getActivationDetails(token: string) {
    return this.prisma.activation_tokens
      .findUnique({
        where: { token_hash: hashActivationToken(token) },
        include: {
          usuarios: {
            select: {
              cedula: true,
              estado: true,
              estudiantes: {
                select: { nombre: true, apellido: true },
              },
            },
          },
        },
      })
      .then((activation) => {
        if (
          !activation ||
          activation.expires_at <= new Date() ||
          activation.usuarios.estado !== false ||
          !activation.usuarios.estudiantes
        ) {
          throw new BadRequestException(
            'El enlace de activación no es válido o ya venció.',
          );
        }

        return {
          cedula: activation.usuarios.cedula,
          nombre: `${activation.usuarios.estudiantes.nombre} ${activation.usuarios.estudiantes.apellido}`,
        };
      });
  }

  async activateAccount({ token, password }: ActivateAccountDto) {
    if (
      typeof password !== 'string' ||
      password.length < 8 ||
      password.length > 128
    ) {
      throw new BadRequestException(
        'La contraseña debe tener entre 8 y 128 caracteres.',
      );
    }

    const tokenHash = hashActivationToken(token);
    const now = new Date();
    const hashedPassword = await bcrypt.hash(password, BCRYPT_ROUNDS);

    await this.prisma.$transaction(async (tx) => {
      const activation = await tx.activation_tokens.findUnique({
        where: { token_hash: tokenHash },
      });

      if (!activation || activation.expires_at <= now) {
        throw new BadRequestException(
          'El enlace de activación no es válido o ya venció.',
        );
      }

      const consumed = await tx.activation_tokens.deleteMany({
        where: { token_hash: tokenHash, expires_at: { gt: now } },
      });

      if (consumed.count !== 1) {
        throw new BadRequestException(
          'El enlace de activación ya fue utilizado.',
        );
      }

      await tx.usuarios.update({
        where: { id: activation.usuario_id },
        data: { password: hashedPassword, estado: true },
      });
    });

    return { message: 'Tu cuenta fue activada. Ya puedes iniciar sesión.' };
  }

  private signToken(id: number, cedula: string, roles: string[]): string {
    const payload: JwtPayload = { sub: id, cedula, roles };
    return jwt.sign(payload, getJwtSecret(), {
      expiresIn: JWT_EXPIRES_IN,
    } as jwt.SignOptions);
  }

  private isBcryptHash(value: string): boolean {
    return /^\$2[aby]\$/.test(value);
  }
}
