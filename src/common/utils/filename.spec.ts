import { parseDatasetFilename } from './filename';

describe('parseDatasetFilename', () => {
  it('accepts filenames with year', () => {
    expect(parseDatasetFilename('orders_2025.csv')).toEqual({
      isValid: true,
      detectedPeriod: '2025',
    });
  });

  it('accepts filenames with year and month', () => {
    expect(parseDatasetFilename('orders_2025-04.xlsx')).toEqual({
      isValid: true,
      detectedPeriod: '2025-04',
    });
  });

  it('rejects filenames without date pattern', () => {
    expect(parseDatasetFilename('my-file.xlsx')).toEqual({
      isValid: false,
      detectedPeriod: null,
    });
  });
});
