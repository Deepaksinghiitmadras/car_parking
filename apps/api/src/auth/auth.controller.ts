import { Body, Controller, Get, Post, Req, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './auth.guard';
import { UserRole } from '@parkingspot/shared';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('request-otp')
  requestOtp(@Body() body: { mobile: string; email?: string }) {
    return this.authService.requestOtp(body.mobile, body.email);
  }

  @Post('verify-otp')
  verifyOtp(
    @Body() body: { mobile: string; otp: string; name?: string; role?: UserRole },
  ) {
    return this.authService.verifyOtp(body.mobile, body.otp, body.name, body.role);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  getMe(@Req() req: { user: { sub: string } }) {
    return this.authService.getMe(req.user.sub);
  }
}
