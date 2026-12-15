import {
  Body,
  Controller,
  Get,
  HttpCode,
  Post,
  Query,
  Res,
  UseFilters,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ApiOkResponse,
  ApiOperation,
  ApiQuery,
  ApiTags,
} from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import type { FastifyReply } from 'fastify';
import { BillingFacade } from './application/billing.facade';
import { serializeComplete } from './billing.controller';
import { BillingExceptionFilter } from './billing.exception-filter';
import { BillingDomainError } from './domain/billing.errors';
import type { CompletePaymentResult } from './domain/billing.types';
import { PaymentCompleteResponseDto } from './dto/billing-response.dto';
import { ZarinpalWebhookDto } from './dto/billing.dto';

@ApiTags('billing')
@SkipThrottle()
@UseFilters(BillingExceptionFilter)
@Controller('billing')
export class BillingWebhookController {
  constructor(
    private readonly billing: BillingFacade,
    private readonly config: ConfigService,
  ) {}

  @Get('callback/zarinpal')
  @ApiOperation({
    summary: 'ZarinPal browser return URL; verifies payment then redirects',
  })
  @ApiQuery({ name: 'Authority', required: false })
  @ApiQuery({ name: 'authority', required: false })
  @ApiQuery({ name: 'Status', required: false })
  @ApiQuery({ name: 'status', required: false })
  async zarinpalCallback(
    @Query('Authority') authorityUpper: string | undefined,
    @Query('authority') authorityLower: string | undefined,
    @Query('Status') statusUpper: string | undefined,
    @Query('status') statusLower: string | undefined,
    @Res({ passthrough: false }) reply: FastifyReply,
  ) {
    const appPublicUrl = this.config.getOrThrow<string>(
      'app.billing.appPublicUrl',
    );
    try {
      const result = await this.billing.completePayment({
        authority: authorityUpper || authorityLower,
        status: statusUpper || statusLower,
      });
      void reply.redirect(resultRedirectUrl(appPublicUrl, result), 302);
    } catch (error) {
      if (error instanceof BillingDomainError) {
        const params = new URLSearchParams({
          status: 'failed',
          outcome: 'gateway_failed',
          code: error.code,
        });
        void reply.redirect(
          `${trimSlash(appPublicUrl)}/billing/result?${params.toString()}`,
          302,
        );
        return;
      }
      throw error;
    }
  }

  @Post('webhooks/zarinpal')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Idempotent ZarinPal verify webhook (same complete path as callback)',
  })
  @ApiOkResponse({ type: PaymentCompleteResponseDto })
  async zarinpalWebhook(@Body() body: ZarinpalWebhookDto) {
    const result = await this.billing.completePayment({
      authority: body.authority,
      status: body.status,
    });
    return serializeComplete(result);
  }
}

export function resultRedirectUrl(
  appPublicUrl: string,
  result: CompletePaymentResult,
): string {
  const params = new URLSearchParams({
    status: result.status,
    outcome: result.outcome,
  });
  if (result.planCode) params.set('planCode', result.planCode);
  return `${trimSlash(appPublicUrl)}/billing/result?${params.toString()}`;
}

function trimSlash(url: string): string {
  return url.replace(/\/+$/, '');
}
