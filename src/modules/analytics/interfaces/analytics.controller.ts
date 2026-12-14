import { Body, Controller, Get, HttpCode, HttpStatus, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import type { Request } from 'express';
import { Public } from '@modules/auth/infrastructure/decorators/public.decorator';
import { RolesGuard } from '@modules/auth/infrastructure/guards/roles.guard';
import { Roles } from '@modules/auth/infrastructure/decorators/roles.decorator';
import { AnalyticsService } from '../application/analytics.service';

export class PageViewDto {
  @IsString() @MaxLength(500) path: string;
  @IsOptional() @IsString() @MaxLength(500) referrer?: string;
}

@ApiTags('analytics')
@Controller()
export class AnalyticsController {
  constructor(private readonly analytics: AnalyticsService) {}

  /** Chamado pelo site a cada página aberta. Responde sempre 204, mesmo quando a visita não conta. */
  @Public()
  @Throttle({ default: { limit: 120, ttl: 60000 } })
  @Post('analytics/pageview')
  @HttpCode(HttpStatus.NO_CONTENT)
  @ApiOperation({ summary: 'Registar uma página vista (sem cookies, sem guardar o IP)' })
  async pageView(@Body() dto: PageViewDto, @Req() req: Request): Promise<void> {
    if (req.headers['dnt'] === '1' || req.headers['sec-gpc'] === '1') return;
    await this.analytics.record({
      path: dto.path,
      referrer: dto.referrer,
      ip: req.ip,
      userAgent: req.headers['user-agent'],
    });
  }

  @ApiBearerAuth()
  @UseGuards(RolesGuard)
  @Roles('ADMIN')
  @Get('admin/platform/visits')
  @ApiOperation({ summary: 'Visitas ao site (só administradores)' })
  visits(@Query('days') days?: string) {
    const parsed = Number.parseInt(days ?? '', 10);
    const range = Number.isNaN(parsed) ? 30 : Math.min(Math.max(parsed, 7), 365);
    return this.analytics.summary(range);
  }
}
