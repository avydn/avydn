import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  Req,
  Res,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiBody,
  ApiConsumes,
  ApiCreatedResponse,
  ApiNoContentResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { CHAT_RATE_LIMIT } from '../../common/http/rate-limit';
import { ShutdownSignalService } from '../../common/lifecycle/shutdown-signal.service';
import type { FastifyReply, FastifyRequest } from 'fastify';
import { AuthGuard, CurrentUser, type AuthUser } from '../../common/auth';
import { AiTutorFacade } from './application/ai-tutor.facade';
import { AiTutorExceptionFilter } from './ai-tutor.exception-filter';
import { AiTutorDomainError } from './domain/ai-tutor.errors';
import { CreateConversationDto, SendMessageDto } from './dto/chat.dto';
import {
  ConversationMessagesQueryDto,
  ListConversationsQueryDto,
  UpdateConversationDto,
} from './dto/conversation-history.dto';
import {
  ConversationResponseDto,
  ConversationSummaryResponseDto,
  DailyUsageResponseDto,
  OcrStatusResponseDto,
  UploadedAttachmentResponseDto,
} from './dto/conversation-response.dto';
import type {
  ConversationRecord,
  ConversationSummaryRecord,
} from './infrastructure/persistence/conversation.repository';

@ApiTags('ai-tutor')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@UseFilters(AiTutorExceptionFilter)
@Controller('conversations')
export class AiTutorController {
  constructor(
    private readonly tutor: AiTutorFacade,
    private readonly shutdown: ShutdownSignalService,
  ) {}

  @Get()
  @ApiOperation({ summary: 'List the current student conversations' })
  @ApiOkResponse({ type: [ConversationSummaryResponseDto] })
  async list(
    @CurrentUser() user: AuthUser,
    @Query() query: ListConversationsQueryDto,
  ) {
    const paginated =
      query.q !== undefined ||
      query.page !== undefined ||
      query.pageSize !== undefined ||
      query.archived !== undefined;
    if (!paginated) {
      const items = await this.tutor.list(user);
      return items.map(serializeSummary);
    }
    const result = await this.tutor.listPage(user, {
      q: query.q,
      page: query.page,
      pageSize: query.pageSize,
      archived:
        query.archived === undefined
          ? undefined
          : query.archived === 'true' || query.archived === '1',
    });
    return {
      items: result.items.map(serializeSummary),
      total: result.total,
      page: result.page,
      pageSize: result.pageSize,
    };
  }

  @Post()
  @ApiOperation({
    summary: 'Start a conversation, optionally with a first question',
  })
  @ApiCreatedResponse({ type: ConversationResponseDto })
  async create(
    @CurrentUser() user: AuthUser,
    @Body() body: CreateConversationDto,
  ) {
    const conversation = await this.tutor.create(user, body);
    return serializeConversation(conversation);
  }

  @Get('quota')
  @ApiOperation({ summary: 'Get the current student daily AI question quota' })
  @ApiOkResponse({ type: DailyUsageResponseDto })
  async quota(@CurrentUser() user: AuthUser) {
    const usage = await this.tutor.quota(user);
    return {
      date: usage.date,
      used: usage.used,
      limit: usage.limit,
      planCode: usage.planCode ?? 'free',
      status: usage.status ?? (usage.planCode === 'free' ? 'free' : 'active'),
      endsAt: usage.endsAt ?? null,
      expiringSoon: usage.expiringSoon ?? false,
    };
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get a conversation thread' })
  @ApiOkResponse({ type: ConversationResponseDto })
  async getOne(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const conversation = await this.tutor.getById(user, id);
    return serializeConversation(conversation);
  }

  @Post(':id/attachments')
  @HttpCode(201)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: { file: { type: 'string', format: 'binary' } },
    },
  })
  @ApiOperation({ summary: 'Upload a homework photo for this conversation' })
  @ApiCreatedResponse({ type: UploadedAttachmentResponseDto })
  async upload(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: FastifyRequest,
  ) {
    const file = await request.file();
    if (!file) {
      throw new AiTutorDomainError('VALIDATION', 'عکس را انتخاب کنید.');
    }
    const buffer = await file.toBuffer();
    // #27: with the 20MB global cap, an oversized photo arrives truncated
    // instead of throwing (throwFileSizeLimit: false) — reject it with the
    // same 5MB validation message the domain layer uses, never store a
    // partial image.
    if (file.file.truncated) {
      throw new AiTutorDomainError(
        'VALIDATION',
        'حجم عکس باید حداکثر ۵ مگابایت باشد.',
      );
    }
    return this.tutor.upload(user, id, {
      bytes: buffer,
      declaredMime: file.mimetype,
      sizeBytes: buffer.byteLength,
    });
  }

  @Get(':id/attachments/:attachmentId/ocr-status')
  @ApiOperation({ summary: 'Track async OCR job status for an attachment' })
  @ApiOkResponse({ type: OcrStatusResponseDto })
  async ocrStatus(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('attachmentId', ParseUUIDPipe) attachmentId: string,
  ) {
    return this.tutor.ocrStatus(user, id, attachmentId);
  }

  @Post(':id/messages')
  @HttpCode(200)
  @Throttle({
    default: { limit: CHAT_RATE_LIMIT.limit, ttl: CHAT_RATE_LIMIT.ttl },
  })
  @ApiOperation({
    summary: 'Send a student message and receive the tutor reply (JSON or SSE)',
  })
  @ApiOkResponse({ type: ConversationResponseDto })
  async send(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SendMessageDto,
    @Req() request: FastifyRequest,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const wantsStream = String(request.headers.accept ?? '').includes(
      'text/event-stream',
    );
    if (!wantsStream) {
      const conversation = await this.tutor.send(user, id, {
        content: body.content,
        attachmentIds: body.attachmentIds,
      });
      return serializeConversation(conversation);
    }

    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    const abort = new AbortController();
    let finished = false;
    request.raw.on('close', () => {
      if (!finished) abort.abort();
    });
    // Graceful shutdown (#25): also abort when the process drains, so the
    // stream ends cleanly (finally below) instead of being cut by SIGKILL
    // when `stop_grace_period` expires. The use-case persists partial
    // tokens already emitted, same as on client disconnect.
    const signal = AbortSignal.any([abort.signal, this.shutdown.signal]);

    const write = (event: string, data: unknown) => {
      reply.raw.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    try {
      await this.tutor.sendStream(
        user,
        id,
        { content: body.content, attachmentIds: body.attachmentIds },
        {
          signal,
          emit: (event) => {
            if (event.event === 'done') {
              write('done', serializeConversation(event.data));
              return;
            }
            write(event.event, event.data);
          },
        },
      );
    } catch (error) {
      if (!signal.aborted) {
        if (error instanceof AiTutorDomainError) {
          write('error', { code: error.code, message: error.message });
        } else {
          write('error', {
            code: 'LLM_UNAVAILABLE',
            message:
              'دریافت پاسخ از معلم هوشمند ناموفق بود. لطفاً دوباره تلاش کنید.',
          });
        }
      }
    } finally {
      finished = true;
      reply.raw.end();
    }
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Rename or archive a conversation' })
  @ApiOkResponse({ type: ConversationResponseDto })
  async update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: UpdateConversationDto,
  ) {
    const conversation = await this.tutor.update(user, id, {
      title: body.title,
      archived:
        body.archived === undefined
          ? undefined
          : body.archived === 'true' || body.archived === '1',
    });
    return serializeConversation(conversation);
  }

  @Get(':id/messages')
  @ApiOperation({ summary: 'Older messages for a conversation (paginated)' })
  async messages(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ConversationMessagesQueryDto,
  ) {
    return this.tutor.messages(
      user,
      id,
      query.before ? new Date(query.before) : null,
      query.limit ?? 30,
    );
  }

  @Get(':id/export')
  @Header('Content-Type', 'text/plain; charset=utf-8')
  @ApiOperation({ summary: 'Export a conversation as plain text' })
  async export(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const conversation = await this.tutor.getById(user, id);
    const lines = [
      `${conversation.title} — ${conversation.subject}`,
      ...conversation.messages
        .filter((message) => message.role !== 'system')
        .map(
          (message) =>
            `${message.role === 'user' ? 'دانشآموز' : 'معلم'}: ${message.content}`,
        ),
    ];
    return lines.join('\n\n');
  }

  @Delete(':id')
  @HttpCode(204)
  @ApiOperation({ summary: 'Delete a conversation' })
  @ApiNoContentResponse()
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.tutor.remove(user, id);
  }
}

export function serializeConversation(conversation: ConversationRecord) {
  return {
    id: conversation.id,
    userId: conversation.studentId,
    subject: conversation.subject,
    title: conversation.title,
    messages: conversation.messages.map((message) => ({
      id: message.id,
      role: message.role,
      content: message.content,
      metaJson: message.metaJson ?? null,
      createdAt: message.createdAt.toISOString(),
      attachments: (message.attachments ?? []).map((attachment) => ({
        id: attachment.id,
        mime: attachment.mime,
        sizeBytes: attachment.sizeBytes,
        signedUrl: attachment.signedUrl ?? null,
        ocrStatus: attachment.ocrStatus,
        ocrAttempts: attachment.ocrAttempts,
        ocrErrorCode: attachment.ocrErrorCode,
      })),
    })),
    createdAt: conversation.createdAt.toISOString(),
    updatedAt: conversation.updatedAt.toISOString(),
  };
}

function serializeSummary(item: ConversationSummaryRecord) {
  return {
    id: item.id,
    subject: item.subject,
    title: item.title,
    preview: item.preview,
    updatedAt: item.updatedAt.toISOString(),
    messageCount: item.messageCount,
    archivedAt: item.archivedAt ? item.archivedAt.toISOString() : null,
  };
}
