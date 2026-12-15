import { ApiProperty } from '@nestjs/swagger';
import { ProfileResponseDto } from '../../profile/dto/profile-response.dto';

export class AuthTokensResponseDto {
  @ApiProperty()
  accessToken!: string;

  @ApiProperty()
  refreshToken!: string;

  @ApiProperty({
    description: 'Access token expiry as unix epoch milliseconds',
  })
  expiresAt!: number;

  @ApiProperty({ type: ProfileResponseDto })
  user!: ProfileResponseDto;
}

export class OkResponseDto {
  @ApiProperty()
  ok!: true;
}
