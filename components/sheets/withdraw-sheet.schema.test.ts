import { createForm1Schema } from './withdraw-sheet.schema';

const availableBalance = 10_000;
const schema = createForm1Schema(availableBalance);

const validInput = {
  bankAccountId: 'bank-account-uuid-1',
  amount: 5000,
};

describe('withdraw-sheet createForm1Schema', () => {
  it('accepts a valid withdrawal request within the available balance', () => {
    const result = schema.safeParse(validInput);
    expect(result.success).toBe(true);
  });

  it('rejects a missing bank account selection', () => {
    const result = schema.safeParse({ ...validInput, bankAccountId: '' });
    expect(result.success).toBe(false);
  });

  it('rejects an amount below the 100 minimum', () => {
    const result = schema.safeParse({ ...validInput, amount: 99 });
    expect(result.success).toBe(false);
  });

  it('accepts the 100 minimum boundary', () => {
    const result = schema.safeParse({ ...validInput, amount: 100 });
    expect(result.success).toBe(true);
  });

  it('rejects a non-numeric amount', () => {
    const result = schema.safeParse({ ...validInput, amount: NaN });
    expect(result.success).toBe(false);
  });

  it('accepts a withdrawal for exactly the available balance', () => {
    const result = schema.safeParse({ ...validInput, amount: availableBalance });
    expect(result.success).toBe(true);
  });

  it('rejects a withdrawal for more than the available balance', () => {
    const result = schema.safeParse({ ...validInput, amount: availableBalance + 1 });
    expect(result.success).toBe(false);
  });

  it('rejects any positive amount when the available balance is zero', () => {
    const zeroBalanceSchema = createForm1Schema(0);
    const result = zeroBalanceSchema.safeParse({ ...validInput, amount: 100 });
    expect(result.success).toBe(false);
  });

  it('builds an independent schema per call, reflecting the balance passed in', () => {
    const smallBalanceSchema = createForm1Schema(200);
    const largeBalanceSchema = createForm1Schema(1_000_000);

    expect(smallBalanceSchema.safeParse({ ...validInput, amount: 500 }).success).toBe(false);
    expect(largeBalanceSchema.safeParse({ ...validInput, amount: 500 }).success).toBe(true);
  });
});
