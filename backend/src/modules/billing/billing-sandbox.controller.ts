import {
  Body,
  Controller,
  HttpCode,
  Post,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { AuthGuard, CurrentUser, type AuthUser } from '../../common/auth';
import { BillingFacade } from './application/billing.facade';
import { serializeComplete } from './billing.controller';
import { BillingExceptionFilter } from './billing.exception-filter';
import { PaymentCompleteResponseDto } from './dto/billing-response.dto';
import { SandboxCompleteDto } from './dto/billing.dto';

@ApiTags('billing')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@UseFilters(BillingExceptionFilter)
@Controller('billing')
export class BillingSandboxController {
  constructor(private readonly billing: BillingFacade) {}

  @Post('sandbox/complete')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Complete a fake-gateway payment (development and test only)',
  })
  @ApiOkResponse({ type: PaymentCompleteResponseDto })
  async sandboxComplete(
    @CurrentUser() user: AuthUser,
    @Body() body: SandboxCompleteDto,
  ) {
    const result = await this.billing.completeSandbox(user, body);
    return serializeComplete(result);
  }
}
