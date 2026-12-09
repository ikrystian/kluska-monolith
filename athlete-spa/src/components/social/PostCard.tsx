'use client';

import { useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { MoreVertical, Edit, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useUser } from '@/lib/db-hooks';
import { useToast } from '@/hooks/use-toast';
import { SocialPost } from '@/lib/types';
import { resolveMediaUrl } from '@/lib/api-client';
import { resolveStoredImageUrl } from '@/lib/upload';
import { LikeButton } from './LikeButton';
import { SocialAvatar } from './SocialAvatar';
import { dateLocale, t } from '@/i18n';

interface PostCardProps {
  post: SocialPost;
  onLike: (postId: string) => void;
  onEdit?: (post: SocialPost) => void;
  onDelete?: (postId: string) => void;
  onProfileClick: (userId: string) => void;
}

export function PostCard({ post, onLike, onEdit, onDelete, onProfileClick }: PostCardProps) {
  const { user } = useUser();
  const { toast } = useToast();
  const [isLiking, setIsLiking] = useState(false);

  const isLiked = user ? post.likes.includes(user.uid) : false;
  const isAuthor = user?.uid === post.authorId;
  const isAdmin = user?.role === 'admin';

  const handleLike = async () => {
    if (!user) {
      toast({
        title: t('Wymagane logowanie'),
        description: t('Zaloguj się, aby polubić post.'),
        variant: 'destructive',
      });
      return;
    }

    setIsLiking(true);
    try {
      await onLike(post.id);
    } catch (error) {
      toast({
        title: t('Błąd'),
        description: t('Nie udało się polubić posta.'),
        variant: 'destructive',
      });
    } finally {
      setIsLiking(false);
    }
  };

  const handleEdit = () => {
    if (onEdit) {
      onEdit(post);
    }
  };

  const handleDelete = () => {
    if (onDelete) {
      onDelete(post.id);
    }
  };

  const formatTimeAgo = (date: SocialPost['createdAt']) => {
    try {
      const parsed =
        date instanceof Date
          ? date
          : typeof date === 'object' && date !== null && 'toDate' in date && typeof date.toDate === 'function'
            ? date.toDate()
            : new Date(String(date));
      return formatDistanceToNow(parsed, {
        addSuffix: true,
        locale: dateLocale(),
      });
    } catch {
      return t('niedawno');
    }
  };

  return (
    <article className="overflow-hidden rounded-2xl border border-border/50 bg-card">
      {/* Header */}
      <div className="flex items-center gap-3 px-4 pb-3 pt-4">
        <button
          type="button"
          className="flex min-w-0 flex-1 items-center gap-3 text-left transition-opacity hover:opacity-80"
          onClick={() => onProfileClick(post.authorId)}
        >
          <SocialAvatar
            user={{
              userId: post.authorId,
              displayName: post.authorNickname,
              nickname: post.authorNickname,
              avatarUrl: post.authorAvatarUrl,
            }}
            className="h-10 w-10 ring-2 ring-social/25"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold">@{post.authorNickname}</p>
            <p className="text-xs text-muted-foreground">{formatTimeAgo(post.createdAt)}</p>
          </div>
        </button>

        {(isAuthor || isAdmin) && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="ghost" size="icon" className="h-9 w-9 shrink-0 rounded-full text-muted-foreground" aria-label={t('Opcje posta')}>
                <MoreVertical className="h-4 w-4" />
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              {isAuthor && (
                <DropdownMenuItem onClick={handleEdit}>
                  <Edit className="mr-2 h-4 w-4" />
                  {t('Edytuj')}
                </DropdownMenuItem>
              )}
              <DropdownMenuItem onClick={handleDelete} className="text-destructive focus:text-destructive">
                <Trash2 className="mr-2 h-4 w-4" />
                {t('Usuń')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>

      {/* Description */}
      {post.description && (
        <p className="whitespace-pre-wrap break-words px-4 pb-3 text-[15px] leading-relaxed">{post.description}</p>
      )}

      {/* Image */}
      <div className="px-3">
        <div className="overflow-hidden rounded-xl bg-secondary">
          <img
            src={resolveMediaUrl(resolveStoredImageUrl(post.imageUrl))}
            alt={post.description ? t('Zdjęcie: {description}', { description: post.description }) : t('Zdjęcie z treningu')}
            className="block max-h-[30rem] w-full object-cover"
            loading="lazy"
          />
        </div>
      </div>

      {/* Action bar */}
      <div className="mt-2 flex items-center justify-between border-t border-border/40 px-2 py-1.5">
        <LikeButton liked={isLiked} count={post.likes?.length || 0} disabled={isLiking} onClick={handleLike} />
      </div>
    </article>
  );
}
