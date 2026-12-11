import { Body, Controller, Get, Post, Put, Req, UseGuards } from '@nestjs/common';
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

  @Post('admin-login')
  adminLogin(@Body() body: { identifier: string; passcode: string }) {
    return this.authService.adminLogin(body.identifier, body.passcode);
  }

  @UseGuards(JwtAuthGuard)
  @Get('me')
  getMe(@Req() req: { user: { sub: string } }) {
    return this.authService.getMe(req.user.sub);
  }

  @UseGuards(JwtAuthGuard)
  @Get('owner-profile')
  getOwnerProfile(@Req() req: { user: { sub: string } }) {
    return this.authService.getOwnerProfile(req.user.sub);
  }

  @UseGuards(JwtAuthGuard)
  @Put('owner-profile')
  updateOwnerProfile(
    @Req() req: { user: { sub: string } },
    @Body() body: { address?: string; payoutProfileReference?: string },
  ) {
    return this.authService.updateOwnerProfile(req.user.sub, body);
  }
}
