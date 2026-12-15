import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
  UseFilters,
  UseGuards,
} from '@nestjs/common';
import {
  ApiBearerAuth,
  ApiCreatedResponse,
  ApiOkResponse,
  ApiOperation,
  ApiTags,
} from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { FastifyReply } from 'fastify';
import { AuthGuard, CurrentUser, type AuthUser } from '../../common/auth';
import { MESSAGING_SEND_RATE_LIMIT } from '../../common/http/rate-limit';
import { MessagingFacade } from './application/messaging.facade';
import { MessagingExceptionFilter } from './messaging.exception-filter';
import { MessagingDomainError } from './domain/messaging.errors';
import {
  ListMessagesQueryDto,
  OpenSupportThreadDto,
  SendMessageDto,
  SimulateReplyDto,
} from './dto/messaging.dto';
import {
  DirectMessageResponseDto,
  ThreadSummaryResponseDto,
} from './dto/messaging-response.dto';

@ApiTags('messaging')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@UseFilters(MessagingExceptionFilter)
@Controller('messaging')
export class MessagingController {
  constructor(private readonly messaging: MessagingFacade) {}

  @Get('threads')
  @ApiOperation({ summary: 'List demo support threads with unread counts' })
  @ApiOkResponse({ type: [ThreadSummaryResponseDto] })
  async list(@CurrentUser() user: AuthUser) {
    return this.messaging.listThreads(user);
  }

  @Post('threads')
  @ApiOperation({ summary: 'Open (or reuse) the demo support thread' })
  @ApiCreatedResponse({ type: ThreadSummaryResponseDto })
  async open(
    @CurrentUser() user: AuthUser,
    @Body() body: OpenSupportThreadDto,
    @Res({ passthrough: true }) reply: FastifyReply,
  ) {
    const { created } = await this.messaging.openSupportThread(
      user,
      body.subject,
    );
    reply.status(created ? 201 : 200);
    const threads = await this.messaging.listThreads(user);
    // The freshly created thread is always first (newest lastMessageAt).
    return { thread: threads[0] ?? null, created };
  }

  @Get('threads/:id')
  @ApiOperation({ summary: 'Get thread metadata; 404 for non-participants' })
  @ApiOkResponse({ type: ThreadSummaryResponseDto })
  async getOne(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    const threads = await this.messaging.listThreads(user);
    const found = threads.find((thread) => thread.id === id);
    if (!found) {
      throw new MessagingDomainError('NOT_FOUND', 'گفتگو پیدا نشد.');
    }
    return found;
  }

  @Get('threads/:id/messages')
  @ApiOperation({
    summary: 'List messages in a thread, newest last within the page',
  })
  @ApiOkResponse({ type: [DirectMessageResponseDto] })
  async messages(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: ListMessagesQueryDto,
  ) {
    return this.messaging.listMessages(
      user,
      id,
      query.before ? new Date(query.before) : null,
      query.limit ?? 30,
    );
  }

  @Post('threads/:id/messages')
  @HttpCode(201)
  @Throttle({
    default: {
      limit: MESSAGING_SEND_RATE_LIMIT.limit,
      ttl: MESSAGING_SEND_RATE_LIMIT.ttl,
    },
  })
  @ApiOperation({ summary: 'Send a message to the demo support thread' })
  @ApiCreatedResponse({ type: DirectMessageResponseDto })
  async send(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SendMessageDto,
  ) {
    return this.messaging.send(user, id, body.content);
  }

  @Post('threads/:id/read')
  @HttpCode(200)
  @ApiOperation({ summary: 'Mark a thread as read' })
  @ApiOkResponse({ description: '{ unreadCount: 0 }' })
  async read(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return this.messaging.markRead(user, id);
  }

  @Post('threads/:id/simulate-reply')
  @HttpCode(201)
  @ApiOperation({ summary: 'Demo-only canned reply (404 in production)' })
  @ApiCreatedResponse({ type: DirectMessageResponseDto })
  async simulate(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() body: SimulateReplyDto,
  ) {
    return this.messaging.simulateReply(user, id, body.content);
  }
}
