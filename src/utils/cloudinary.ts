/**
 * Rewrites Cloudinary URLs to request an appropriately sized, auto-formatted asset
 * (`w_96` for list thumbnails, `w_800` for detail/LCP images). Non-Cloudinary URLs are returned unchanged.
 */
export function optimizeCloudinaryUrl(
  url: string | undefined,
  width: number
): string | undefined {
  if (!url) return url;
  if (!url.includes('res.cloudinary.com/') || !url.includes('/upload/')) {
    return url;
  }

  const safeWidth = Math.max(16, Math.round(width));
  if (/(\/|,)w_\d+\b/.test(url)) {
    return url.replace(/(\/|,)w_\d+\b/g, `$1w_${safeWidth}`);
  }

  return url.replace('/upload/', `/upload/c_limit,w_${safeWidth},f_auto,q_auto/`);
}
