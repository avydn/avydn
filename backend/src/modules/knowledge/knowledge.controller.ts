import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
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
import type { FastifyRequest } from 'fastify';
import { AuthGuard, CurrentUser, type AuthUser } from '../../common/auth';
import { KNOWLEDGE_UPLOAD_RATE_LIMIT } from '../../common/http/rate-limit';
import { KnowledgeFacade } from './application/knowledge.facade';
import { KnowledgeExceptionFilter } from './knowledge.exception-filter';
import { KnowledgeDomainError } from './domain/knowledge.errors';
import {
  CreateKnowledgeTextDto,
  ListKnowledgeQueryDto,
  SearchKnowledgeDto,
} from './dto/knowledge.dto';
import {
  KnowledgeDocumentResponseDto,
  KnowledgeSearchResponseDto,
} from './dto/knowledge-response.dto';
import type { KnowledgeDocumentRecord } from './infrastructure/persistence/knowledge.repository';
import type { KnowledgeSearchResult } from './application/search-knowledge.use-case';

@ApiTags('knowledge')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@UseFilters(KnowledgeExceptionFilter)
@Controller('knowledge')
export class KnowledgeController {
  constructor(private readonly knowledge: KnowledgeFacade) {}

  @Post('documents/text')
  @ApiOperation({ summary: 'Ingest a plain-text knowledge document (admin)' })
  @ApiCreatedResponse({ type: KnowledgeDocumentResponseDto })
  async createText(
    @CurrentUser() user: AuthUser,
    @Body() body: CreateKnowledgeTextDto,
  ) {
    const document = await this.knowledge.ingestText(user, body);
    return serializeDocument(document);
  }

  @Post('documents')
  @HttpCode(201)
  @Throttle({
    default: {
      limit: KNOWLEDGE_UPLOAD_RATE_LIMIT.limit,
      ttl: KNOWLEDGE_UPLOAD_RATE_LIMIT.ttl,
    },
  })
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        title: { type: 'string' },
        subject: { type: 'string' },
        grade: { type: 'integer' },
        track: { type: 'string' },
      },
      required: ['file'],
    },
  })
  @ApiOperation({ summary: 'Upload a PDF or text knowledge document (admin)' })
  @ApiCreatedResponse({ type: KnowledgeDocumentResponseDto })
  async upload(@CurrentUser() user: AuthUser, @Req() request: FastifyRequest) {
    const fields: Record<string, string> = {};
    let bytes: Uint8Array | null = null;
    let declaredMime: string | undefined;
    for await (const part of request.parts()) {
      if (part.type === 'file') {
        bytes = await part.toBuffer();
        // #27: `throwFileSizeLimit: false` (register-multipart) makes an
        // oversized upload arrive truncated at the global 20MB cap instead
        // of throwing — never ingest a partial file.
        if (part.file.truncated) {
          throw new KnowledgeDomainError(
            'VALIDATION',
            'حجم فایل باید حداکثر ۲۰ مگابایت باشد.',
          );
        }
        declaredMime = part.mimetype;
      } else {
        fields[part.fieldname] = String(part.value);
      }
    }
    if (!bytes) {
      throw new KnowledgeDomainError('VALIDATION', 'فایلی انتخاب نشد.');
    }
    const grade = fields.grade ? Number(fields.grade) : undefined;
    if (
      grade !== undefined &&
      (!Number.isInteger(grade) || grade < 1 || grade > 12)
    ) {
      throw new KnowledgeDomainError('VALIDATION', 'پایه تحصیلی نامعتبر است.');
    }
    const document = await this.knowledge.ingestFile(user, {
      bytes,
      declaredMime,
      title: fields.title,
      subject: fields.subject,
      grade,
      track: fields.track,
    });
    return serializeDocument(document);
  }

  @Get('documents')
  @ApiOperation({ summary: 'List knowledge documents (admin)' })
  @ApiOkResponse({ type: KnowledgeDocumentResponseDto })
  async list(
    @CurrentUser() user: AuthUser,
    @Query() query: ListKnowledgeQueryDto,
  ) {
    const result = await this.knowledge.listDocuments(user, {
      subject: query.subject,
      grade: query.grade,
      status: query.status,
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 20,
    });
    return {
      items: result.items.map(serializeDocument),
      total: result.total,
      page: query.page ?? 1,
      pageSize: query.pageSize ?? 20,
    };
  }

  @Get('documents/:id')
  @ApiOperation({ summary: 'Get a knowledge document (admin)' })
  @ApiOkResponse({ type: KnowledgeDocumentResponseDto })
  async getOne(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return serializeDocument(await this.knowledge.getDocument(user, id));
  }

  @Post('documents/:id/reindex')
  @HttpCode(200)
  @ApiOperation({ summary: 'Re-embed a knowledge document (admin)' })
  @ApiOkResponse({ type: KnowledgeDocumentResponseDto })
  async reindex(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    return serializeDocument(await this.knowledge.reindexDocument(user, id));
  }

  @Delete('documents/:id')
  @HttpCode(204)
  @ApiNoContentResponse()
  @ApiOperation({ summary: 'Delete a knowledge document (admin)' })
  async remove(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
  ) {
    await this.knowledge.removeDocument(user, id);
  }

  @Post('search')
  @HttpCode(200)
  @ApiOperation({ summary: 'Search the knowledge base (admin)' })
  @ApiOkResponse({ type: KnowledgeSearchResponseDto })
  async search(
    @CurrentUser() user: AuthUser,
    @Body() body: SearchKnowledgeDto,
  ) {
    return serializeSearch(
      await this.knowledge.searchDocuments(user, {
        query: body.query,
        subject: body.subject,
        grade: body.grade,
        topK: body.topK,
      }),
    );
  }
}

function serializeDocument(document: KnowledgeDocumentRecord) {
  return {
    id: document.id,
    title: document.title,
    subject: document.subject,
    grade: document.grade,
    track: document.track,
    sourceType: document.sourceType,
    status: document.status,
    chunkCount: document.chunkCount,
    errorMessage: document.errorMessage,
    createdAt: document.createdAt.toISOString(),
    updatedAt: document.updatedAt.toISOString(),
  };
}

function serializeSearch(result: KnowledgeSearchResult) {
  return {
    citations: result.citations,
    contents: result.chunks.map((chunk) =>
      chunk.content.length > 800 ? chunk.content.slice(0, 800) : chunk.content,
    ),
    disabled: result.disabled,
  };
}
