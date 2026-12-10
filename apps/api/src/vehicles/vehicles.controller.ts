import { Body, Controller, Delete, Get, Param, Post, Req, UseGuards } from '@nestjs/common';
import { VehiclesService } from './vehicles.service';
import { JwtAuthGuard } from '../auth/auth.guard';
import { VehicleType } from '@parkingspot/shared';

@UseGuards(JwtAuthGuard)
@Controller('vehicles')
export class VehiclesController {
  constructor(private readonly vehiclesService: VehiclesService) {}

  @Get()
  list(@Req() req: { user: { sub: string } }) {
    return this.vehiclesService.listForCustomer(req.user.sub);
  }

  @Post()
  add(
    @Req() req: { user: { sub: string } },
    @Body()
    body: {
      registrationNumber: string;
      make?: string;
      model?: string;
      vehicleType: VehicleType;
      colour?: string;
    },
  ) {
    return this.vehiclesService.addForCustomer(req.user.sub, body);
  }

  @Delete(':id')
  remove(@Req() req: { user: { sub: string } }, @Param('id') id: string) {
    return this.vehiclesService.deleteForCustomer(req.user.sub, id);
  }
}
