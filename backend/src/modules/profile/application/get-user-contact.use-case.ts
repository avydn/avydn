import { Inject, Injectable } from '@nestjs/common';
import {
  PROFILE_REPOSITORY,
  type ProfileRepository,
} from '../infrastructure/persistence/profile.repository';

export type UserContact = {
  email: string | null;
  fullName: string | null;
};

@Injectable()
export class GetUserContactUseCase {
  constructor(
    @Inject(PROFILE_REPOSITORY)
    private readonly profiles: ProfileRepository,
  ) {}

  async execute(userId: string): Promise<UserContact | null> {
    const record = await this.profiles.findByUserId(userId);
    if (!record) {
      return null;
    }
    return { email: record.email, fullName: record.fullName };
  }
}
