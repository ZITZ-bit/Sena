import { Body, Controller, Get, Param, Post, Res } from '@nestjs/common';
import type { Response } from 'express';

import { AuthService } from './auth.service';
import { ActivateAccountDto } from './dto/activate-account.dto';
import { LoginDto } from './dto/login.dto';
import { Public } from './public.decorator';
import { CurrentUser } from './current-user.decorator';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Public()
  @Post('login')
  login(@Body() loginDto: LoginDto, @Res({ passthrough: true }) res: Response) {
    return this.authService.login(loginDto, res);
  }

  @Public()
  @Get('activation/:token')
  getActivationDetails(@Param('token') token: string) {
    return this.authService.getActivationDetails(token);
  }

  @Public()
  @Post('activation')
  activateAccount(@Body() activationDto: ActivateAccountDto) {
    return this.authService.activateAccount(activationDto);
  }

  @Get('me')
  me(@CurrentUser('sub') userId: number) {
    return this.authService.me(userId);
  }

  @Public()
  @Post('logout')
  logout(@Res({ passthrough: true }) res: Response) {
    return this.authService.logout(res);
  }
}
