import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../../prisma/prisma.service';
import {
  generateEmailToken,
  hashEmailToken,
  type EmailTokenPurpose,
} from '../domain/email-token';

@Injectable()
export class EmailTokenService {
  constructor(private readonly prisma: PrismaService) {}

  async issue(
    userId: string,
    purpose: EmailTokenPurpose,
    ttlMs: number,
  ): Promise<{ token: string; expiresAt: Date }> {
    const token = generateEmailToken();
    const expiresAt = new Date(Date.now() + ttlMs);

    await this.prisma.$transaction([
      this.prisma.emailToken.updateMany({
        where: { userId, purpose, consumedAt: null },
        data: { consumedAt: new Date() },
      }),
      this.prisma.emailToken.create({
        data: {
          userId,
          purpose,
          tokenHash: hashEmailToken(token),
          expiresAt,
        },
      }),
    ]);

    return { token, expiresAt };
  }

  async consume(
    token: string,
    purpose: EmailTokenPurpose,
  ): Promise<{ userId: string } | null> {
    const tokenHash = hashEmailToken(token);
    const record = await this.prisma.emailToken.findUnique({
      where: { tokenHash },
      select: {
        id: true,
        userId: true,
        purpose: true,
        expiresAt: true,
        consumedAt: true,
      },
    });

    if (
      !record ||
      record.purpose !== purpose ||
      record.consumedAt ||
      record.expiresAt.getTime() <= Date.now()
    ) {
      return null;
    }

    const consumed = await this.prisma.emailToken.updateMany({
      where: { id: record.id, consumedAt: null },
      data: { consumedAt: new Date() },
    });
    if (consumed.count !== 1) return null;

    return { userId: record.userId };
  }
}
