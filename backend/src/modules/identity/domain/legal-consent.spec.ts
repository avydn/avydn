import { IdentityDomainError } from './identity.errors';
import { assertRegisterLegalConsent } from './legal-consent';

describe('assertRegisterLegalConsent', () => {
  it('rejects registration without accepted terms', () => {
    try {
      assertRegisterLegalConsent({
        role: 'parent',
        acceptedTerms: false,
      });
      throw new Error('expected failure');
    } catch (error) {
      expect(error).toBeInstanceOf(IdentityDomainError);
      expect(error).toMatchObject({ code: 'TERMS_NOT_ACCEPTED' });
    }
  });

  it('rejects a student account without parental consent', () => {
    try {
      assertRegisterLegalConsent({
        role: 'student',
        acceptedTerms: true,
      });
      throw new Error('expected failure');
    } catch (error) {
      expect(error).toBeInstanceOf(IdentityDomainError);
      expect(error).toMatchObject({ code: 'PARENTAL_CONSENT_REQUIRED' });
    }
  });

  it('allows a parent with terms accepted', () => {
    expect(() =>
      assertRegisterLegalConsent({
        role: 'parent',
        acceptedTerms: true,
      }),
    ).not.toThrow();
  });

  it('allows a student with terms and parental consent', () => {
    expect(() =>
      assertRegisterLegalConsent({
        role: 'student',
        acceptedTerms: true,
        parentalConsent: true,
      }),
    ).not.toThrow();
  });
});
