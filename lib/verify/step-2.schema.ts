import * as z from 'zod';
import type * as ImagePicker from 'expo-image-picker';
import { emojiRegex } from '@/lib/utils';

export const formSchema = z.object({
  // Required: Category IDs for skills/services
  categoryIds: z.array(z.string()).min(1, 'Select at least 1 category'),

  // Required: Years of experience
  yearsOfExperience: z
    .string()
    .min(1, 'Years of experience is required')
    .refine((val) => {
      const num = Number(val);
      return !isNaN(num) && num >= 1 && num <= 50;
    }, 'Years of experience must be between 1 and 50'),

  // Optional: Professional license number
  professionalLicenseNumber: z
    .string()
    .refine((val) => !emojiRegex.test(val), 'License number cannot contain emojis.'),

  // Optional: License issue state
  licenseIssueState: z.string(),

  // Optional: License issue date (ISO format)
  licenseIssueDate: z.string(),
});

/**
 * Formats file size in bytes to megabytes with 1 decimal place
 * @param bytes - File size in bytes
 * @returns Formatted size string (e.g., "2.5 MB")
 */
export function formatSizeToMB(bytes: number | undefined | null): string {
  if (!bytes || bytes === 0) {
    return '0.0 MB';
  }

  const megabytes = bytes / (1024 * 1024);
  return `${megabytes.toFixed(1)} MB`;
}

export function isUnsupportedPickedAsset(asset: ImagePicker.ImagePickerAsset): boolean {
  const uri = asset.uri.toLowerCase();

  return (
    asset.mimeType?.includes('heic') ||
    asset.mimeType?.includes('heif') ||
    asset.mimeType?.includes('avif') ||
    uri.endsWith('.heic') ||
    uri.endsWith('.heif') ||
    uri.endsWith('.avif')
  );
}
