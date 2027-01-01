import { Body, Controller, Get, Post, Put, Req, UseGuards } from '@nestjs/common';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './auth.guard';
import { UserRole } from '@parkingspot/shared';

@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('signup')
  signup(
    @Body()
    body: {
      name: string;
      mobile: string;
      email?: string;
      password: string;
      role?: UserRole;
      otp?: string;
      referredBy?: string;
    },
  ) {
    return this.authService.signup(body);
  }

  @Post('login-password')
  loginPassword(@Body() body: { identifier: string; password: string }) {
    return this.authService.loginWithPassword(body.identifier, body.password);
  }

  @Post('request-otp')
  requestOtp(@Body() body: { mobile?: string; identifier?: string; email?: string }) {
    return this.authService.requestOtp(body.identifier || body.mobile || '', body.email);
  }

  @Post('verify-otp')
  verifyOtp(
    @Body()
    body: {
      mobile?: string;
      identifier?: string;
      otp: string;
      name?: string;
      role?: UserRole;
    },
  ) {
    return this.authService.verifyOtp(
      body.identifier || body.mobile || '',
      body.otp,
      body.name,
      body.role,
    );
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
  @Get('wallet')
  getWallet(@Req() req: { user: { sub: string } }) {
    return this.authService.getWallet(req.user.sub);
  }

  @UseGuards(JwtAuthGuard)
  @Put('profile')
  updateProfile(
    @Req() req: { user: { sub: string } },
    @Body() body: { name?: string; profilePhotoUrl?: string },
  ) {
    return this.authService.updateProfile(req.user.sub, body);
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
    @Body()
    body: {
      aadhaarName?: string;
      address?: string;
      docType?: string;
      docUrl?: string;
      payoutProfileReference?: string;
    },
  ) {
    return this.authService.updateOwnerProfile(req.user.sub, body);
  }
}
