import { Reflector } from '@nestjs/core';

import { RolesGuard } from './roles.guard';

describe('RolesGuard', () => {
  let guard: RolesGuard;
  let reflector: Reflector;

  const contextWith = (user: any) =>
    ({
      switchToHttp: () => ({ getRequest: () => ({ user }) }),
      getHandler: () => jest.fn(),
      getClass: () => jest.fn(),
    }) as any;

  beforeEach(() => {
    reflector = new Reflector();
    guard = new RolesGuard(reflector);
  });

  it('permite cuando no hay roles requeridos', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(undefined);
    expect(guard.canActivate(contextWith({}))).toBe(true);
  });

  it('permite un rol válido', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['Administrador']);
    expect(guard.canActivate(contextWith({ roles: ['Administrador'] }))).toBe(
      true,
    );
  });

  it('niega un rol inválido', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['Administrador']);
    expect(() =>
      guard.canActivate(contextWith({ roles: ['Estudiante'] })),
    ).toThrow();
  });

  it('niega cuando no hay usuario', () => {
    jest.spyOn(reflector, 'getAllAndOverride').mockReturnValue(['Administrador']);
    expect(() => guard.canActivate(contextWith(undefined))).toThrow();
  });
});