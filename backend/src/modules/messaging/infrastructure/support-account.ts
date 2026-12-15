import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaService } from '../../../prisma/prisma.service';
import { MessagingDomainError } from '../domain/messaging.errors';

/** Demo support account: explicit config id, otherwise the first platform admin. */
@Injectable()
export class SupportAccountResolver {
  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService,
  ) {}

  async resolve(): Promise<string> {
    const configured = (
      this.config.get<string>('app.messaging.supportUserId') ?? ''
    ).trim();
    if (configured) {
      const found = await this.prisma.user.findUnique({
        where: { id: configured },
        select: { id: true, status: true },
      });
      if (found && found.status === 'active') return found.id;
    }
    const admin = await this.prisma.user.findFirst({
      where: { role: 'platform_admin', status: 'active' },
      orderBy: { createdAt: 'asc' },
      select: { id: true },
    });
    if (!admin) {
      throw new MessagingDomainError(
        'UNAVAILABLE',
        'حساب پشتیبانی دمو پیکربندی نشده است.',
      );
    }
    return admin.id;
  }
}
