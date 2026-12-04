import { createSchema, DateTime } from '../src';

describe('DateTime()', () => {
  const schema = () => createSchema({ at: DateTime(new Date('2020-01-01'), new Date('2030-01-01')) });

  it('accepts ISO 8601 strings and produces a Date', () => {
    for (const at of ['2025-05-01T10:00:00Z', '2025-05-01T10:00:00.123+06:00', '2025-05-01']) {
      const result = schema().safeParse({ at });
      expect(result.success).toBe(true);
      expect((result as any).data.at).toBeInstanceOf(Date);
    }
  });

  it('accepts Date instances', () => {
    expect(schema().safeParse({ at: new Date('2025-01-01') }).success).toBe(true);
  });

  it.each([['2019-01-01'], ['2031-01-01'], ['not a date'], ['2025-02-30'], ['05/01/2025'], [1700000000000], [null]])('rejects %s', at => {
    expect(schema().safeParse({ at }).success).toBe(false);
  });
});
