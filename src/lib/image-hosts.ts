/**
 * Other sites whose pictures the Next.js optimizer may download and resize.
 *
 * Kept short on purpose: the optimizer fetches and decodes whatever address it
 * is given, for anyone who asks. A picture from any other site is shown as it
 * is, without the optimizer (components/ui/app-image).
 */
export const OPTIMIZED_IMAGE_HOSTS = ['images.unsplash.com', 'picsum.photos', 'placehold.co'];
