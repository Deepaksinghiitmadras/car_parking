import { Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { ScheduleModule } from '@nestjs/schedule';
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
import { VehiclesController } from './vehicles/vehicles.controller';
import { VehiclesService } from './vehicles/vehicles.service';
import { SupportController } from './support/support.controller';
import { SupportService } from './support/support.service';
import { NotificationsController } from './notifications/notifications.controller';
import { HealthController } from './health.controller';
import { EmailService } from './email/email.service';

@Module({
  imports: [
    ScheduleModule.forRoot(),
    JwtModule.register({
      global: true,
      secret: process.env.JWT_SECRET || 'dev-parkingspot-secret',
      signOptions: { expiresIn: '7d' },
    }),
  ],
  controllers: [
    HealthController,
    AuthController,
    SpacesController,
    BookingsController,
    AdminController,
    VehiclesController,
    SupportController,
    NotificationsController,
  ],
  providers: [
    DatabaseService,
    RedisService,
    EmailService,
    AuthService,
    SpacesService,
    BookingsService,
    AdminService,
    VehiclesService,
    SupportService,
  ],
})
export class AppModule {}
