import * as z from 'zod';

export const formSchema = z.object({
  bankCode: z.string().min(1, 'Bank is required.'),
  bankName: z.string().min(1, 'Bank Name is required.'),
  accountNumber: z.string().regex(/^\d{10}$/, 'Account number must be exactly 10 digits.'),
  setAsDefault: z.boolean(),
});

/**
 * Nigerian NUBAN account numbers are exactly 10 digits. The verify-account-name
 * lookup only fires once this is satisfied — see VerificationHandler in add-bank.tsx.
 */
export function shouldVerifyAccount(accountNumber: string, bankCode: string): boolean {
  return Boolean(accountNumber) && accountNumber.length === 10 && Boolean(bankCode);
}
