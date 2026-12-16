import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

class NotificationPreferencesResponseDto {
  @ApiProperty()
  email!: boolean;

  @ApiProperty()
  sms!: boolean;

  @ApiProperty()
  push!: boolean;
}

class StudentProfileResponseDto {
  @ApiPropertyOptional({ nullable: true })
  grade!: number | null;

  @ApiPropertyOptional({ nullable: true })
  track!: string | null;

  @ApiProperty({ type: [String] })
  subjects!: string[];

  @ApiPropertyOptional({ nullable: true })
  inviteCode!: string | null;

  @ApiPropertyOptional({ nullable: true })
  schoolName!: string | null;

  @ApiPropertyOptional({ nullable: true })
  birthYear!: number | null;

  @ApiProperty()
  completed!: boolean;
}

class ParentProfileResponseDto {
  @ApiProperty()
  completed!: boolean;

  @ApiProperty()
  linkedChildrenCount!: number;
}

export class ProfileResponseDto {
  @ApiProperty()
  id!: string;

  @ApiPropertyOptional({ nullable: true })
  email!: string | null;

  @ApiPropertyOptional({ nullable: true })
  phone!: string | null;

  @ApiPropertyOptional({ nullable: true })
  fullName!: string | null;

  @ApiProperty()
  role!: string;

  @ApiProperty()
  locale!: string;

  @ApiProperty()
  status!: string;

  @ApiPropertyOptional({ nullable: true })
  emailVerifiedAt!: string | null;

  @ApiProperty({ type: NotificationPreferencesResponseDto })
  notifications!: NotificationPreferencesResponseDto;

  @ApiProperty()
  createdAt!: string;

  @ApiProperty()
  updatedAt!: string;

  @ApiPropertyOptional({ type: StudentProfileResponseDto, nullable: true })
  student!: StudentProfileResponseDto | null;

  @ApiPropertyOptional({ type: ParentProfileResponseDto, nullable: true })
  parent!: ParentProfileResponseDto | null;
}

export class ChildSummaryResponseDto {
  @ApiProperty()
  linkId!: string;

  @ApiProperty()
  id!: string;

  @ApiPropertyOptional({ nullable: true })
  fullName!: string | null;

  @ApiPropertyOptional({ nullable: true })
  email!: string | null;

  @ApiPropertyOptional({ nullable: true })
  grade!: number | null;

  @ApiPropertyOptional({ nullable: true })
  track!: string | null;

  @ApiProperty({ type: [String] })
  subjects!: string[];

  @ApiPropertyOptional({ nullable: true })
  inviteCode!: string | null;

  @ApiProperty()
  relation!: string;

  @ApiPropertyOptional({ nullable: true })
  verifiedAt!: string | null;

  @ApiProperty()
  linkedAt!: string;
}

export class PendingParentLinkResponseDto {
  @ApiProperty()
  linkId!: string;

  @ApiProperty()
  parentId!: string;

  @ApiPropertyOptional({ nullable: true })
  parentFullName!: string | null;

  @ApiPropertyOptional({ nullable: true })
  parentEmail!: string | null;

  @ApiProperty()
  linkedAt!: string;
}
