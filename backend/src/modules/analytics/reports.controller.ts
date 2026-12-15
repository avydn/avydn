import {
  Controller,
  Get,
  Header,
  Param,
  ParseUUIDPipe,
  Query,
  StreamableFile,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiProduces,
  ApiTags,
} from '@nestjs/swagger';
import { AuthGuard, CurrentUser, type AuthUser } from '../../common/auth';
import { AnalyticsFacade } from './application/analytics.facade';
import { AnalyticsExceptionFilter } from './analytics.exception-filter';
import { ReportCardQueryDto } from './dto/report-card.dto';

@ApiTags('analytics')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@UseFilters(AnalyticsExceptionFilter)
@Controller('reports')
export class ReportsController {
  constructor(private readonly analytics: AnalyticsFacade) {}

  @Get('report-card/:studentId/pdf')
  @Header('Content-Type', 'application/pdf')
  @ApiOperation({ summary: 'Download the student report card as Persian PDF' })
  @ApiProduces('application/pdf')
  @ApiOkResponse({ description: 'PDF binary' })
  async reportCardPdf(
    @CurrentUser() user: AuthUser,
    @Param('studentId', ParseUUIDPipe) studentId: string,
    @Query() query: ReportCardQueryDto,
  ) {
    const report = await this.analytics.getReportCardPdf(user, studentId, {
      from: query.from,
      to: query.to,
    });
    return new StreamableFile(report.buffer, {
      type: 'application/pdf',
      disposition: `attachment; filename="${report.fileName}"`,
    });
  }

  @Get('report-card/:studentId')
  @ApiOperation({ summary: 'Student report card (self or verified parent)' })
  @ApiOkResponse({ description: 'Report card payload' })
  async reportCard(
    @CurrentUser() user: AuthUser,
    @Param('studentId', ParseUUIDPipe) studentId: string,
    @Query() query: ReportCardQueryDto,
  ) {
    return this.analytics.getReportCard(user, studentId, {
      from: query.from,
      to: query.to,
    });
  }

  @Get('weekly/:studentId')
  @Header('Content-Type', 'application/pdf')
  @ApiOperation({ summary: 'Download the weekly progress report as PDF' })
  @ApiProduces('application/pdf')
  @ApiOkResponse({ description: 'PDF binary' })
  async weekly(
    @CurrentUser() user: AuthUser,
    @Param('studentId', ParseUUIDPipe) studentId: string,
  ) {
    const report = await this.analytics.getWeeklyReportPdf(user, studentId);
    return new StreamableFile(report.buffer, {
      type: 'application/pdf',
      disposition: `attachment; filename="${report.fileName}"`,
    });
  }
}
