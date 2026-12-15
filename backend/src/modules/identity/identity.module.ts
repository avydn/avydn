import { Module } from '@nestjs/common';
import { MailModule } from '../mail/mail.module';
import { ProfileModule } from '../profile/profile.module';
import { IdentityFacade } from './application/identity.facade';
import { EmailTokenService } from './infrastructure/email-token.service';
import { PrismaRefreshTokenStore } from './infrastructure/prisma-refresh-token.store';
import { REFRESH_TOKEN_STORE } from './infrastructure/refresh-token.store';
import { TokenService } from './infrastructure/token.service';
import { IdentityController } from './identity.controller';

@Module({
  imports: [ProfileModule, MailModule],
  controllers: [IdentityController],
  providers: [
    {
      provide: REFRESH_TOKEN_STORE,
      useClass: PrismaRefreshTokenStore,
    },
    TokenService,
    EmailTokenService,
    IdentityFacade,
  ],
  exports: [TokenService],
})
export class IdentityModule {}
