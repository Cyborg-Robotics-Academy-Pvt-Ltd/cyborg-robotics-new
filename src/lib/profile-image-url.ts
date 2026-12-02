const LEGACY_CLOUD_NAME = "dgbbkclfa";
const PROFILE_CLOUD_NAME = "tagraqag";
export const DEFAULT_PROFILE_IMAGE = "/profileImage.png";

export function getProfileImageUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;

  return value
    .trim()
    .replace(
      `res.cloudinary.com/${LEGACY_CLOUD_NAME}/`,
      `res.cloudinary.com/${PROFILE_CLOUD_NAME}/`,
    );
}
