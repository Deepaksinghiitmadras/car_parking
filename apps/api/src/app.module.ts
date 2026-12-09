import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { DatabaseService } from './db/database.service';
import { RedisService } from './redis/redis.service';
import { AuthController } from './auth/auth.controller';
import { AuthService } from './auth/auth.service';
import { SpacesController } from './spaces/spaces.controller';
import { SpacesService } from './spaces/spaces.service';
import { BookingsController } from './bookings/bookings.controller';
import { BookingsService } from './bookings/bookings.service';
import { AdminController } from './admin/admin.controller';
import { AdminService } from './admin/admin.service';

@Module({
  imports: [
    JwtModule.register({
      global: true,
      secret: process.env.JWT_SECRET || 'dev-parkingspot-secret',
      signOptions: { expiresIn: '7d' },
    }),
  ],
  controllers: [
    AuthController,
    SpacesController,
    BookingsController,
    AdminController,
  ],
  providers: [
    DatabaseService,
    RedisService,
    AuthService,
    SpacesService,
    BookingsService,
    AdminService,
  ],
})
export class AppModule {}
