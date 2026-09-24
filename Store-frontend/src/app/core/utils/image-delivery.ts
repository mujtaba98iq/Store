/**
 * Product images are stored on Cloudinary exactly as they were uploaded - up to
 * the 5 MB the API accepts - so a card that draws one in a 320px band would
 * otherwise pull the whole original down to do it.
 *
 * Cloudinary reads its transformations from a path segment immediately after
 * `/image/upload/`, which is what this inserts. The stored asset is never
 * touched: the same upload serves a thumbnail and a full-screen view, and the
 * size is decided by whoever is drawing it.
 */
const CLOUDINARY_DELIVERY = /^(https?:\/\/res\.cloudinary\.com\/[^/]+\/image\/upload\/)(.+)$/i;

/**
 * A transformation segment is a comma-separated list of `key_value` pairs, which
 * is what tells one apart from the version (`v1712345678`) or the public id that
 * otherwise comes first. A URL that already carries one belongs to whoever built
 * it, so it is left alone rather than transformed twice.
 */
const ALREADY_TRANSFORMED = /^[^/]*_[^/]*\//;

/**
 * The same upload, delivered no wider than `width` and in the best format the
 * reader's browser accepts.
 *
 * - `f_auto` answers in WebP or AVIF wherever the request says it takes them,
 * - `q_auto` picks the quality that still holds up for that particular picture,
 * - `c_limit` only ever scales down, so an upload smaller than the box keeps its
 *   own size rather than being blown up to fill it.
 *
 * Anything that is not a Cloudinary delivery URL comes back untouched - the
 * legacy `imagePath` column points at other hosts, and a local asset is served
 * by whatever is hosting the app.
 */
export function imageDeliveryUrl(url: string, width: number): string {
  const match = CLOUDINARY_DELIVERY.exec(url);
  if (!match) {
    return url;
  }

  const [, endpoint, asset] = match;

  return ALREADY_TRANSFORMED.test(asset)
    ? url
    : `${endpoint}f_auto,q_auto,c_limit,w_${width}/${asset}`;
}
