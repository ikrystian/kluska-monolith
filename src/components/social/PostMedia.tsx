import { Play } from 'lucide-react';
import { resolveStoredImageUrl } from '@/lib/upload';
import { cn } from '@/lib/utils';

interface PostMediaProps {
  post: { imageUrl?: string; videoUrl?: string; description?: string };
  className?: string;
  /** Still tile for grids instead of a playable video. */
  thumbnail?: boolean;
}

/** Photo or video of a community post. */
export function PostMedia({ post, className, thumbnail = false }: PostMediaProps) {
  const image = resolveStoredImageUrl(post.imageUrl);
  if (!post.videoUrl) {
    return <img src={image} alt={post.description || 'Zdjęcie posta'} className={className} loading="lazy" />;
  }

  const video = resolveStoredImageUrl(post.videoUrl);
  if (!thumbnail) {
    return (
      <video src={video} poster={image || undefined} className={cn('bg-black', className)} controls playsInline preload="metadata" />
    );
  }
  return (
    <>
      {image ? (
        <img src={image} alt={post.description || 'Film'} className={className} loading="lazy" />
      ) : (
        // #t makes iOS draw a frame instead of an empty box.
        <video src={`${video}#t=0.1`} className={className} muted playsInline preload="metadata" />
      )}
      <span className="pointer-events-none absolute inset-0 grid place-items-center">
        <Play className="h-9 w-9 rounded-full bg-black/50 p-2 text-white" fill="currentColor" />
      </span>
    </>
  );
}
