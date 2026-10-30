import { formSchema } from './become-artisan.schema';

describe('become-artisan formSchema', () => {
  it('accepts at least one selected category', () => {
    const result = formSchema.safeParse({ categoryIds: ['category-uuid-1'] });
    expect(result.success).toBe(true);
  });

  it('accepts multiple selected categories', () => {
    const result = formSchema.safeParse({
      categoryIds: ['category-uuid-1', 'category-uuid-2'],
    });
    expect(result.success).toBe(true);
  });

  it('rejects an empty category selection', () => {
    const result = formSchema.safeParse({ categoryIds: [] });
    expect(result.success).toBe(false);
  });

  it('rejects a missing categoryIds field', () => {
    const result = formSchema.safeParse({});
    expect(result.success).toBe(false);
  });
});
