import { formSchema, formatSizeToMB, isUnsupportedPickedAsset } from './step-2.schema';
import type { ImagePickerAsset } from 'expo-image-picker';

const validInput = {
  categoryIds: ['category-uuid-1'],
  yearsOfExperience: '5',
  professionalLicenseNumber: '',
  licenseIssueState: '',
  licenseIssueDate: '',
};

describe('step-2 formSchema', () => {
  it('accepts a minimal valid onboarding payload', () => {
    const result = formSchema.safeParse(validInput);
    expect(result.success).toBe(true);
  });

  it('rejects an empty category selection', () => {
    const result = formSchema.safeParse({ ...validInput, categoryIds: [] });
    expect(result.success).toBe(false);
  });

  it('rejects missing years of experience', () => {
    const result = formSchema.safeParse({ ...validInput, yearsOfExperience: '' });
    expect(result.success).toBe(false);
  });

  it('rejects non-numeric years of experience', () => {
    const result = formSchema.safeParse({ ...validInput, yearsOfExperience: 'five' });
    expect(result.success).toBe(false);
  });

  it('rejects years of experience outside the 1-50 range', () => {
    expect(formSchema.safeParse({ ...validInput, yearsOfExperience: '0' }).success).toBe(false);
    expect(formSchema.safeParse({ ...validInput, yearsOfExperience: '51' }).success).toBe(false);
  });

  it('accepts the boundary values of 1 and 50 years', () => {
    expect(formSchema.safeParse({ ...validInput, yearsOfExperience: '1' }).success).toBe(true);
    expect(formSchema.safeParse({ ...validInput, yearsOfExperience: '50' }).success).toBe(true);
  });

  it('rejects a license number containing emojis', () => {
    const result = formSchema.safeParse({
      ...validInput,
      professionalLicenseNumber: 'LIC123😀',
    });
    expect(result.success).toBe(false);
  });
});

describe('formatSizeToMB', () => {
  it('formats bytes to megabytes with one decimal place', () => {
    expect(formatSizeToMB(2_621_440)).toBe('2.5 MB');
  });

  it('returns 0.0 MB for undefined, null, or zero', () => {
    expect(formatSizeToMB(undefined)).toBe('0.0 MB');
    expect(formatSizeToMB(null)).toBe('0.0 MB');
    expect(formatSizeToMB(0)).toBe('0.0 MB');
  });
});

describe('isUnsupportedPickedAsset', () => {
  function makeAsset(overrides: Partial<ImagePickerAsset>): ImagePickerAsset {
    return { uri: 'file:///photo.jpg', mimeType: 'image/jpeg', ...overrides } as ImagePickerAsset;
  }

  it('allows a standard jpeg', () => {
    expect(isUnsupportedPickedAsset(makeAsset({}))).toBeFalsy();
  });

  it('allows a standard png', () => {
    expect(
      isUnsupportedPickedAsset(makeAsset({ uri: 'file:///photo.png', mimeType: 'image/png' }))
    ).toBeFalsy();
  });

  it('flags a HEIC asset by mime type', () => {
    expect(isUnsupportedPickedAsset(makeAsset({ mimeType: 'image/heic' }))).toBeTruthy();
  });

  it('flags a HEIF asset by file extension when mimeType is missing', () => {
    expect(
      isUnsupportedPickedAsset(makeAsset({ uri: 'file:///photo.HEIF', mimeType: undefined }))
    ).toBeTruthy();
  });

  it('flags an AVIF asset', () => {
    expect(
      isUnsupportedPickedAsset(makeAsset({ uri: 'file:///photo.avif', mimeType: 'image/avif' }))
    ).toBeTruthy();
  });
});
