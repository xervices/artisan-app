import { formSchema, shouldVerifyAccount } from './add-bank.schema';

const validInput = {
  bankCode: '044',
  bankName: 'Access Bank',
  accountNumber: '0123456789',
  setAsDefault: false,
};

describe('add-bank formSchema', () => {
  it('accepts a fully valid bank account payload', () => {
    const result = formSchema.safeParse(validInput);
    expect(result.success).toBe(true);
  });

  it('rejects a missing bank selection', () => {
    const result = formSchema.safeParse({ ...validInput, bankCode: '' });
    expect(result.success).toBe(false);
  });

  it('rejects an empty account number', () => {
    const result = formSchema.safeParse({ ...validInput, accountNumber: '' });
    expect(result.success).toBe(false);
  });

  // NUBAN account numbers are exactly 10 digits, matching shouldVerifyAccount()'s
  // verify-account-name trigger below — so submit-time validation can no longer
  // pass an account number that was never actually verified.
  it('rejects an account number shorter than 10 digits', () => {
    const result = formSchema.safeParse({ ...validInput, accountNumber: '123' });
    expect(result.success).toBe(false);
  });

  it('rejects an account number longer than 10 digits', () => {
    const result = formSchema.safeParse({ ...validInput, accountNumber: '012345678901' });
    expect(result.success).toBe(false);
  });

  it('rejects an account number containing non-digit characters', () => {
    const result = formSchema.safeParse({ ...validInput, accountNumber: '01234abcde' });
    expect(result.success).toBe(false);
  });
});

describe('shouldVerifyAccount', () => {
  it('triggers verification once the account number reaches 10 digits and a bank is selected', () => {
    expect(shouldVerifyAccount('0123456789', '044')).toBe(true);
  });

  it('does not trigger verification with fewer than 10 digits', () => {
    expect(shouldVerifyAccount('123', '044')).toBe(false);
  });

  it('does not trigger verification with more than 10 digits', () => {
    expect(shouldVerifyAccount('012345678901', '044')).toBe(false);
  });

  it('does not trigger verification without a selected bank', () => {
    expect(shouldVerifyAccount('0123456789', '')).toBe(false);
  });

  it('does not trigger verification with an empty account number', () => {
    expect(shouldVerifyAccount('', '044')).toBe(false);
  });
});
