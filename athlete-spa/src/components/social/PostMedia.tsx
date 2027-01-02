import { Play } from '@/components/icons';
import { resolveMediaUrl } from '@/lib/api-client';
import { resolveStoredImageUrl } from '@/lib/upload';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';

interface PostMediaProps {
  post: { imageUrl?: string; videoUrl?: string; description?: string };
  className?: string;
}

const mediaUrl = (value?: string) => (value ? resolveMediaUrl(resolveStoredImageUrl(value)) : undefined);

/** Photo or playable video of a community post. */
export function PostMedia({ post, className }: PostMediaProps) {
  if (post.videoUrl) {
    return (
      <video
        src={mediaUrl(post.videoUrl)}
        poster={mediaUrl(post.imageUrl)}
        aria-label={post.description ? t('Film: {description}', { description: post.description }) : t('Film z treningu')}
        className={cn('bg-black object-contain', className)}
        controls
        playsInline
        preload="metadata"
      />
    );
  }
  return (
    <img
      src={mediaUrl(post.imageUrl)}
      alt={post.description ? t('Zdjęcie: {description}', { description: post.description }) : t('Zdjęcie z treningu')}
      className={cn('object-cover', className)}
      loading="lazy"
    />
  );
}

/** Still tile for grids; videos get a play badge. The parent must be positioned and carry the label. */
export function PostThumbnail({ post, className }: PostMediaProps) {
  return (
    <>
      {post.imageUrl || !post.videoUrl ? (
        <img src={mediaUrl(post.imageUrl)} alt="" loading="lazy" className={cn('object-cover', className)} />
      ) : (
        // #t makes iOS draw a frame instead of an empty box.
        <video src={`${mediaUrl(post.videoUrl)}#t=0.1`} className={cn('object-cover', className)} muted playsInline preload="metadata" />
      )}
      {post.videoUrl && (
        <span className="pointer-events-none absolute inset-0 grid place-items-center">
          <Play className="h-10 w-10 rounded-full bg-black/50 p-2.5 text-white" fill="currentColor" aria-hidden />
        </span>
      )}
    </>
  );
}
