import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Req,
  UseGuards,
} from '@nestjs/common';
import { CreateSpaceDto, SpacesService } from './spaces.service';
import { JwtAuthGuard, Roles, RolesGuard } from '../auth/auth.guard';
import { ParkingType, VehicleType } from '@parkingspot/shared';

@Controller('spaces')
export class SpacesController {
  constructor(private readonly spacesService: SpacesService) {}

  @Get('offer-banner')
  getOfferBanner() {
    return this.spacesService.getOfferBanner();
  }

  @UseGuards(JwtAuthGuard)
  @Get('search')
  search(
    @Query('q') q?: string,
    @Query('lat') lat?: string,
    @Query('lng') lng?: string,
    @Query('radiusKm') radiusKm?: string,
    @Query('startAt') startAt?: string,
    @Query('endAt') endAt?: string,
    @Query('vehicleType') vehicleType?: VehicleType,
    @Query('parkingType') parkingType?: ParkingType,
    @Query('evCharging') evCharging?: string,
    @Query('carCleaning') carCleaning?: string,
  ) {
    return this.spacesService.searchSpaces({
      q,
      lat: lat ? Number(lat) : undefined,
      lng: lng ? Number(lng) : undefined,
      radiusKm: radiusKm ? Number(radiusKm) : undefined,
      startAt,
      endAt,
      vehicleType,
      parkingType,
      evCharging: evCharging === 'true',
      carCleaning: carCleaning === 'true',
    });
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'ADMIN')
  @Get('owner/my-spaces')
  getMySpaces(@Req() req: { user: { sub: string } }) {
    return this.spacesService.getOwnerSpaces(req.user.sub);
  }

  @UseGuards(JwtAuthGuard)
  @Get(':id')
  getById(@Req() req: { user: { sub: string } }, @Param('id') id: string) {
    return this.spacesService.getSpaceById(id, req.user.sub);
  }

  @UseGuards(JwtAuthGuard)
  @Post(':id/reviews')
  addReview(
    @Req() req: { user: { sub: string } },
    @Param('id') id: string,
    @Body() body: { rating: number; comment: string },
  ) {
    return this.spacesService.addSpaceReview(
      req.user.sub,
      id,
      Number(body.rating),
      body.comment || '',
    );
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'ADMIN')
  @Post()
  create(@Req() req: { user: { sub: string } }, @Body() dto: CreateSpaceDto) {
    return this.spacesService.createSpace(req.user.sub, dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'ADMIN')
  @Post(':id/availability')
  addAvailability(
    @Req() req: { user: { sub: string } },
    @Param('id') id: string,
    @Body() body: { startAt: string; endAt: string },
  ) {
    return this.spacesService.addAvailabilityWindow(
      req.user.sub,
      id,
      body.startAt,
      body.endAt,
    );
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'ADMIN')
  @Post(':id/photos')
  addPhoto(
    @Req() req: { user: { sub: string } },
    @Param('id') id: string,
    @Body()
    body: {
      storageUrl: string;
      photoType?: 'BAY' | 'ENTRY' | 'EXIT' | 'SURROUNDINGS';
      isPrimary?: boolean;
    },
  ) {
    return this.spacesService.addPhoto(
      req.user.sub,
      id,
      body.storageUrl,
      body.photoType,
      body.isPrimary,
    );
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'ADMIN')
  @Post('upload-url')
  getUploadUrl(@Body() body: { filename: string; contentType: string }) {
    return this.spacesService.getUploadUrl(body.filename, body.contentType);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'ADMIN')
  @Patch(':id/resubmit')
  resubmit(
    @Req() req: { user: { sub: string } },
    @Param('id') id: string,
    @Body() dto: Partial<CreateSpaceDto>,
  ) {
    return this.spacesService.resubmitSpace(req.user.sub, id, dto);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'ADMIN')
  @Patch(':id/rate-response')
  respondRate(
    @Req() req: { user: { sub: string } },
    @Param('id') id: string,
    @Body() body: { accept: boolean },
  ) {
    return this.spacesService.respondToRateProposal(req.user.sub, id, body.accept);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'ADMIN')
  @Patch(':id/pause')
  togglePause(
    @Req() req: { user: { sub: string } },
    @Param('id') id: string,
    @Body() body: { pause: boolean },
  ) {
    return this.spacesService.togglePause(req.user.sub, id, body.pause);
  }

  @UseGuards(JwtAuthGuard, RolesGuard)
  @Roles('OWNER', 'ADMIN')
  @Post(':id/block-out')
  addBlockOut(
    @Req() req: { user: { sub: string } },
    @Param('id') id: string,
    @Body() body: { startAt: string; endAt: string; reason?: string },
  ) {
    return this.spacesService.addBlockOut(
      req.user.sub,
      id,
      body.startAt,
      body.endAt,
      body.reason,
    );
  }
}
