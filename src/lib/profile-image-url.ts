const PROFILE_CLOUD_NAME = "tagraqag";
export const DEFAULT_PROFILE_IMAGE = "/profileImage.png";

export function getProfileImageUrl(value: unknown): string | null {
  if (typeof value !== "string" || !value.trim()) return null;

  return value
    .trim()
    .replace(
      /res\.cloudinary\.com\/[^/]+\//,
      `res.cloudinary.com/${PROFILE_CLOUD_NAME}/`,
    );
}

export function getProfileImageThumbnailUrl(
  value: string,
  size: number,
): string {
  if (
    !value.includes("res.cloudinary.com") ||
    !value.includes("/image/upload/")
  ) {
    return value;
  }

  return value.replace(
    "/image/upload/",
    `/image/upload/w_${size},h_${size},c_fill,f_auto,q_auto/`,
  );
}
