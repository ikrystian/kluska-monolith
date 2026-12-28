import NextImage, { type ImageProps } from 'next/image';
import { OPTIMIZED_IMAGE_HOSTS } from '@/lib/image-hosts';

function canOptimize(src: ImageProps['src']): boolean {
  if (typeof src !== 'string') return true;
  // The optimizer asks for the file without the viewer's session, and would keep a copy anyone can fetch.
  if (src.startsWith('/upload-data/private/')) return false;
  if (src.startsWith('/') && !src.startsWith('//')) return true;
  try {
    const { protocol, hostname } = new URL(src);
    return protocol === 'https:' && OPTIMIZED_IMAGE_HOSTS.includes(hostname);
  } catch {
    return false;
  }
}

/**
 * `next/image` for pictures whose address comes from data. Our own files and the
 * known hosts are optimized; `next/image` alone would refuse to show any other one.
 */
export default function AppImage({ unoptimized, ...props }: ImageProps) {
  return <NextImage {...props} unoptimized={unoptimized || !canOptimize(props.src)} />;
}
