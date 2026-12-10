import { Body, Controller, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { SupportService } from './support.service';
import { JwtAuthGuard, Roles, RolesGuard } from '../auth/auth.guard';

@UseGuards(JwtAuthGuard)
@Controller('support')
export class SupportController {
  constructor(private readonly supportService: SupportService) {}

  @Post()
  create(
    @Req() req: { user: { sub: string } },
    @Body() body: { bookingId?: string; category: string; description: string },
  ) {
    return this.supportService.createTicket(req.user.sub, body);
  }

  @Get('my')
  listMine(@Req() req: { user: { sub: string } }) {
    return this.supportService.listMyTickets(req.user.sub);
  }

  @UseGuards(RolesGuard)
  @Roles('ADMIN')
  @Get('admin')
  listAll() {
    return this.supportService.listAllTickets();
  }

  @UseGuards(RolesGuard)
  @Roles('ADMIN')
  @Patch(':id/resolve')
  resolve(
    @Req() req: { user: { sub: string } },
    @Param('id') id: string,
    @Body() body: { resolution: string },
  ) {
    return this.supportService.resolveTicket(req.user.sub, id, body.resolution);
  }
}
