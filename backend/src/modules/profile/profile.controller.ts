import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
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
import { ProfileFacade } from './application/profile.facade';
import type {
  ChildSummary,
  PendingParentLink,
  UserProfileView,
} from './domain/profile.types';
import {
  ChildSummaryResponseDto,
  PendingParentLinkResponseDto,
  ProfileResponseDto,
} from './dto/profile-response.dto';
import {
  StudyTargetResponseDto,
  UpdateStudyTargetDto,
} from './dto/study-target.dto';
import { UpdateProfileDto } from './dto/update-profile.dto';
import { ProfileExceptionFilter } from './profile.exception-filter';

@ApiTags('profile')
@ApiBearerAuth()
@UseGuards(AuthGuard)
@UseFilters(ProfileExceptionFilter)
@Controller('me')
export class ProfileController {
  constructor(private readonly profiles: ProfileFacade) {}

  @Get()
  @ApiOperation({ summary: 'Get current user profile' })
  @ApiOkResponse({ type: ProfileResponseDto })
  async getMe(@CurrentUser() user: AuthUser) {
    const profile = await this.profiles.getProfile(user);
    return serializeProfile(profile);
  }

  @Patch()
  @ApiOperation({
    summary: 'Update current user profile / complete onboarding',
  })
  @ApiOkResponse({ type: ProfileResponseDto })
  async patchMe(@CurrentUser() user: AuthUser, @Body() body: UpdateProfileDto) {
    const profile = await this.profiles.updateProfile(user, body);
    return serializeProfile(profile);
  }

  @Get('children')
  @ApiOperation({ summary: 'List linked children (parents only)' })
  @ApiOkResponse({ type: [ChildSummaryResponseDto] })
  async getChildren(@CurrentUser() user: AuthUser) {
    const children = await this.profiles.listChildren(user);
    return children.map(serializeChild);
  }

  @Get('parent-requests')
  @ApiOperation({
    summary: 'List parent links awaiting my approval (students only)',
  })
  @ApiOkResponse({ type: [PendingParentLinkResponseDto] })
  async getParentRequests(@CurrentUser() user: AuthUser) {
    const links = await this.profiles.listPendingParentLinks(user);
    return links.map(serializePendingParentLink);
  }

  @Post('children/:linkId/approve')
  @HttpCode(200)
  @ApiOperation({ summary: 'Approve a pending parent link (students only)' })
  @ApiOkResponse({ type: ChildSummaryResponseDto })
  async approveParentLink(
    @CurrentUser() user: AuthUser,
    @Param('linkId', ParseUUIDPipe) linkId: string,
  ) {
    const child = await this.profiles.approveParentLink(user, linkId);
    return serializeChild(child);
  }

  @Patch('study-target')
  @ApiOperation({ summary: 'Set the weekly study target in minutes' })
  @ApiOkResponse({ type: StudyTargetResponseDto })
  async patchStudyTarget(
    @CurrentUser() user: AuthUser,
    @Body() body: UpdateStudyTargetDto,
  ) {
    const weeklyStudyTargetMinutes = await this.profiles.updateStudyTarget(
      user,
      body.weeklyStudyTargetMinutes,
    );
    return { weeklyStudyTargetMinutes };
  }
}

function serializeProfile(profile: UserProfileView) {
  return {
    ...profile,
    emailVerifiedAt: profile.emailVerifiedAt?.toISOString() ?? null,
    createdAt: profile.createdAt.toISOString(),
    updatedAt: profile.updatedAt.toISOString(),
  };
}

function serializeChild(child: ChildSummary) {
  return {
    ...child,
    verifiedAt: child.verifiedAt?.toISOString() ?? null,
    linkedAt: child.linkedAt.toISOString(),
  };
}

function serializePendingParentLink(link: PendingParentLink) {
  return {
    ...link,
    linkedAt: link.linkedAt.toISOString(),
  };
}
