import { createParamDecorator, ExecutionContext } from '@nestjs/common';

import { JwtPayload } from './auth.constants';

export const CurrentUser = createParamDecorator(
  (data: keyof JwtPayload | undefined, ctx: ExecutionContext) => {
    const request = ctx.switchToHttp().getRequest<{ user?: JwtPayload }>();
    const user = request.user;
    return data && user ? user[data] : user;
  },
);
