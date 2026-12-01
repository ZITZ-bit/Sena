import * as bcrypt from 'bcryptjs';

import { AuthService } from './auth.service';

process.env.JWT_SECRET = 'test-secret';

describe('AuthService', () => {
  let service: AuthService;
  let usuariosService: any;
  let rolesService: any;
  let prisma: any;
  let res: any;

  beforeEach(() => {
    usuariosService = { findByCedula: jest.fn(), findOne: jest.fn() };
    rolesService = { getUserRoles: jest.fn() };
    prisma = {
      usuarios: { update: jest.fn() },
      activation_tokens: { findUnique: jest.fn(), deleteMany: jest.fn() },
      $transaction: jest.fn(),
    };
    res = { cookie: jest.fn(), clearCookie: jest.fn() };
    service = new AuthService(usuariosService, rolesService, prisma);
  });

  it('rechaza credenciales incorrectas', async () => {
    usuariosService.findByCedula.mockResolvedValue(null);
    await expect(
      service.login({ cedula: '1', password: 'x' } as any, res),
    ).rejects.toThrow();
  });

  it('rechaza usuario inactivo', async () => {
    usuariosService.findByCedula.mockResolvedValue({
      id: 1,
      cedula: '1',
      password: 'x',
      estado: false,
      nombre: 'a',
    });
    await expect(
      service.login({ cedula: '1', password: 'x' } as any, res),
    ).rejects.toThrow();
  });

  it('acepta texto plano y lo actualiza a bcrypt', async () => {
    usuariosService.findByCedula.mockResolvedValue({
      id: 1,
      cedula: '123',
      password: 'plain',
      estado: true,
      nombre: 'a',
    });
    rolesService.getUserRoles.mockResolvedValue([
      { roles: { nombre: 'Estudiante' } },
    ]);

    const result = await service.login(
      { cedula: '123', password: 'plain' } as any,
      res,
    );

    expect(result.usuario.roles).toEqual(['Estudiante']);
    expect(prisma.usuarios.update).toHaveBeenCalledTimes(1);
    const hashed = prisma.usuarios.update.mock.calls[0][0].data.password;
    expect(hashed).toMatch(/^\$2[aby]\$/);
    expect(res.cookie).toHaveBeenCalledTimes(1);
  });

  it('acepta bcrypt sin rehashear', async () => {
    const hash = await bcrypt.hash('secret', 10);
    usuariosService.findByCedula.mockResolvedValue({
      id: 2,
      cedula: '2',
      password: hash,
      estado: true,
      nombre: 'b',
    });
    rolesService.getUserRoles.mockResolvedValue([]);

    await service.login({ cedula: '2', password: 'secret' } as any, res);

    expect(prisma.usuarios.update).not.toHaveBeenCalled();
    expect(res.cookie).toHaveBeenCalledTimes(1);
  });

  it('niega contraseña incorrecta con hash bcrypt', async () => {
    const hash = await bcrypt.hash('secret', 10);
    usuariosService.findByCedula.mockResolvedValue({
      id: 3,
      cedula: '3',
      password: hash,
      estado: true,
      nombre: 'c',
    });

    await expect(
      service.login({ cedula: '3', password: 'wrong' } as any, res),
    ).rejects.toThrow();
    expect(res.cookie).not.toHaveBeenCalled();
  });

  it('me devuelve usuario y roles', async () => {
    usuariosService.findOne.mockResolvedValue({
      id: 5,
      cedula: '5',
      estado: true,
      nombre: 'z',
    });
    rolesService.getUserRoles.mockResolvedValue([
      { roles: { nombre: 'Programador' } },
    ]);

    const result = await service.me(5);
    expect(result.usuario.roles).toEqual(['Programador']);
  });

  it('logout limpia la cookie', () => {
    service.logout(res);
    expect(res.clearCookie).toHaveBeenCalledTimes(1);
  });
});