import { IdentityDomainError } from './identity.errors';

export function assertRegisterLegalConsent(input: {
  role: string;
  acceptedTerms: boolean;
  parentalConsent?: boolean;
}): void {
  if (input.acceptedTerms !== true) {
    throw new IdentityDomainError(
      'TERMS_NOT_ACCEPTED',
      'Accept the terms and privacy policy to create an account',
    );
  }

  if (input.role === 'student' && input.parentalConsent !== true) {
    throw new IdentityDomainError(
      'PARENTAL_CONSENT_REQUIRED',
      'Student accounts require confirmed parental awareness',
    );
  }
}
