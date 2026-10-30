import * as z from 'zod';
import { formatCurrency } from '@/lib/utils';

/**
 * availableBalance must be supplied fresh at render time (it comes from
 * api.getMyEarnings(), not a static value) so the amount field can never
 * validate a withdrawal for more than the artisan actually has.
 */
export function createForm1Schema(availableBalance: number) {
  return z.object({
    bankAccountId: z.string().min(1, 'Select bank account.'),
    amount: z
      .number()
      .min(100, 'Amount cannot be less than 100.')
      .max(
        availableBalance,
        `Amount cannot exceed your available balance of ${formatCurrency(availableBalance)}.`
      ),
  });
}
