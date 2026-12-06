const CLOUD_NAME = import.meta.env.PUBLIC_CLOUDINARY_CLOUD_NAME || 'dluwgr5op';

const TRANSFORMS: Record<string, string> = {
  thumb: 'c_fill,w_200,h_200/f_webp/q_80',
  card: 'c_limit,w_400/f_webp/q_80',
  detail: 'c_limit,w_800/f_webp/q_auto',
  full: 'c_limit,w_1200/f_auto/q_auto',
};

export function minerImageUrl(
  slug: string,
  size: 'thumb' | 'card' | 'detail' | 'full' = 'card'
): string {
  return `https://res.cloudinary.com/${CLOUD_NAME}/image/upload/${TRANSFORMS[size]}/${slug}`;
}

export function coinIconUrl(ticker: string): string {
  return `https://res.cloudinary.com/${CLOUD_NAME}/image/upload/c_fill,w_64,h_64/f_webp/q_80/coins/${ticker.toLowerCase()}`;
}
