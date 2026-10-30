import * as z from 'zod';

export const formSchema = z.object({
  categoryIds: z.array(z.string()).min(1, 'Select at least 1 category'),
});
