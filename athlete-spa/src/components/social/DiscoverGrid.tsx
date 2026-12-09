import { useState } from 'react';
import { Heart, ImagePlus, LayoutGrid, Loader2, Rows3 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useCollection, useDeleteDoc, useUpdateDoc, useUser } from '@/lib/db-hooks';
import { useToast } from '@/hooks/use-toast';
import { haptic } from '@/lib/haptics';
import { resolveMediaUrl } from '@/lib/api-client';
import { resolveStoredImageUrl } from '@/lib/upload';
import { cn } from '@/lib/utils';
import type { SocialPost } from '@/lib/types';
import { PostCard } from './PostCard';
import { CreatePostDialog } from './CreatePostDialog';
import { EditPostDialog } from './EditPostDialog';
import { SocialAvatar } from './SocialAvatar';
import { t } from '@/i18n';

const PAGE_SIZE = 24;
type DiscoverLayout = 'grid' | 'cards';

interface DiscoverGridProps {
  onProfileClick: (userId: string) => void;
  onCreatePost?: () => void;
}

/** Community photo wall with switchable 2-column mosaic and full-card stream. */
export function DiscoverGrid({ onProfileClick, onCreatePost }: DiscoverGridProps) {
  const { user } = useUser();
  const { toast } = useToast();
  const { updateDoc } = useUpdateDoc();
  const { deleteDoc, isLoading: isDeleting } = useDeleteDoc();
  const [limit, setLimit] = useState(PAGE_SIZE);
  const [layout, setLayout] = useState<DiscoverLayout>('grid');
  const [createOpen, setCreateOpen] = useState(false);
  const [openPostId, setOpenPostId] = useState<string | null>(null);
  const [editingPost, setEditingPost] = useState<SocialPost | null>(null);
  const [deletingPostId, setDeletingPostId] = useState<string | null>(null);

  const { data: posts, isLoading, error, refetch } = useCollection<SocialPost>('socialPosts', undefined, {
    sort: { createdAt: -1 },
    limit,
  });

  // Derived from the list so likes/edits show up in the open post after a refetch.
  const openPost = posts?.find(p => p.id === openPostId) ?? null;
  const hasMore = (posts?.length ?? 0) >= limit;

  const openCreator = () => {
    if (onCreatePost) onCreatePost();
    else setCreateOpen(true);
  };

  const handleLike = async (postId: string) => {
    if (!user) return;
    haptic('tap');
    await updateDoc('socialPosts', postId, { toggleLike: true, userId: user.uid });
    refetch();
  };

  const handleDeleteConfirm = async () => {
    if (!deletingPostId) return;
    try {
      await deleteDoc('socialPosts', deletingPostId);
      toast({ title: t('Post usunięty') });
      setOpenPostId(null);
      refetch();
    } catch (err) {
      console.error('Error deleting post:', err);
      toast({ title: t('Błąd'), description: t('Nie udało się usunąć posta.'), variant: 'destructive' });
    } finally {
      setDeletingPostId(null);
    }
  };

  if (error) {
    return (
      <div className="rounded-2xl border border-dashed border-border bg-card/60 p-8 text-center">
        <p className="mb-3 text-sm text-muted-foreground">{t('Nie udało się załadować postów.')}</p>
        <Button size="sm" variant="outline" className="rounded-full" onClick={() => refetch()}>
          {t('Spróbuj ponownie')}
        </Button>
      </div>
    );
  }

  return (
    <div className="stagger-rise space-y-4">
      <div className="flex items-center justify-between gap-3 px-1">
        <div className="min-w-0">
          <h2 className="font-headline text-xl font-bold tracking-tight">{t('Z życia społeczności')}</h2>
          <p className="truncate text-xs text-muted-foreground">{t('Zdjęcia z treningów wszystkich sportowców')}</p>
        </div>

        <div className="flex shrink-0 items-center rounded-xl bg-secondary/80 p-1" role="group" aria-label={t('Widok')}>
          <button
            type="button"
            onClick={() => setLayout('grid')}
            aria-pressed={layout === 'grid'}
            aria-label={t('Widok siatki')}
            className={cn(
              'grid h-8 w-8 place-items-center rounded-lg transition-colors',
              layout === 'grid' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <LayoutGrid className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={() => setLayout('cards')}
            aria-pressed={layout === 'cards'}
            aria-label={t('Widok kart')}
            className={cn(
              'grid h-8 w-8 place-items-center rounded-lg transition-colors',
              layout === 'cards' ? 'bg-background text-foreground shadow-sm' : 'text-muted-foreground hover:text-foreground'
            )}
          >
            <Rows3 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {isLoading && !posts?.length ? (
        <div className="grid grid-cols-2 gap-2.5">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="aspect-[4/5] rounded-2xl" />
          ))}
        </div>
      ) : !posts?.length ? (
        <div className="rounded-2xl border border-dashed border-border bg-card/60 p-8 text-center">
          <span className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-secondary text-primary">
            <ImagePlus className="h-7 w-7" />
          </span>
          <p className="text-sm text-muted-foreground">{t('Brak postów. Wrzuć pierwsze zdjęcie z treningu!')}</p>
          {user && (
            <Button size="sm" className="mt-4 rounded-full px-5" onClick={openCreator}>
              {t('Dodaj post')}
            </Button>
          )}
        </div>
      ) : layout === 'cards' ? (
        <>
          <div className="space-y-4">
            {posts.map(post => (
              <PostCard
                key={post.id}
                post={post}
                onLike={handleLike}
                onEdit={setEditingPost}
                onDelete={setDeletingPostId}
                onProfileClick={onProfileClick}
              />
            ))}
          </div>
          {hasMore && (
            <Button
              variant="outline"
              className="h-11 w-full rounded-full"
              disabled={isLoading}
              onClick={() => setLimit(l => l + PAGE_SIZE)}
            >
              {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t('Pokaż więcej')}
            </Button>
          )}
        </>
      ) : (
        <>
          <ul className="grid grid-cols-2 gap-2.5">
            {posts.map(post => {
              const liked = user ? post.likes?.includes(user.uid) : false;
              const likesCount = post.likes?.length || 0;
              return (
                <li
                  key={post.id}
                  className="group relative overflow-hidden rounded-2xl border border-border/50 bg-card"
                >
                  <button
                    type="button"
                    onClick={() => setOpenPostId(post.id)}
                    className="relative block aspect-[4/5] w-full overflow-hidden bg-secondary text-left"
                    aria-label={
                      post.description
                        ? t('Post @{nickname}: {description}', {
                            nickname: post.authorNickname,
                            description: post.description,
                          })
                        : t('Post @{nickname}', { nickname: post.authorNickname })
                    }
                  >
                    <img
                      src={resolveMediaUrl(resolveStoredImageUrl(post.imageUrl))}
                      alt=""
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                    />
                    <span className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-t from-black/80 via-black/35 to-transparent" />
                    <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 p-2.5 text-white">
                      <div className="flex min-w-0 items-center gap-1.5">
                        <SocialAvatar
                          user={{
                            userId: post.authorId,
                            displayName: post.authorNickname,
                            nickname: post.authorNickname,
                            avatarUrl: post.authorAvatarUrl,
                          }}
                          className="h-6 w-6 shrink-0 border border-white/30 text-[10px]"
                        />
                        <span className="truncate text-xs font-semibold">@{post.authorNickname}</span>
                      </div>
                    </div>
                  </button>

                  {user && (
                    <button
                      type="button"
                      onClick={() => void handleLike(post.id)}
                      aria-pressed={liked}
                      aria-label={liked ? t('Cofnij polubienie') : t('Polub')}
                      className={cn(
                        'absolute right-2 top-2 flex h-8 items-center gap-1 rounded-full px-2.5 text-xs font-bold backdrop-blur-md transition-transform active:scale-90',
                        liked
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-black/45 text-white hover:bg-black/60'
                      )}
                    >
                      <Heart className={cn('h-3.5 w-3.5', liked && 'fill-current')} />
                      <span className="tabular-nums">{likesCount}</span>
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          {hasMore && (
            <Button
              variant="outline"
              className="h-11 w-full rounded-full"
              disabled={isLoading}
              onClick={() => setLimit(l => l + PAGE_SIZE)}
            >
              {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t('Pokaż więcej')}
            </Button>
          )}
        </>
      )}

      <Dialog open={!!openPost} onOpenChange={open => !open && setOpenPostId(null)}>
        <DialogContent className="max-h-[92vh] w-[calc(100%-2rem)] max-w-lg overflow-y-auto rounded-2xl border-0 bg-transparent p-0 pt-12 shadow-none [&>button:last-child]:right-1 [&>button:last-child]:top-1 [&>button:last-child]:grid [&>button:last-child]:h-9 [&>button:last-child]:w-9 [&>button:last-child]:place-items-center [&>button:last-child]:rounded-full [&>button:last-child]:bg-card [&>button:last-child]:opacity-100">
          <DialogTitle className="sr-only">{t('Post @{nickname}', { nickname: openPost?.authorNickname ?? '' })}</DialogTitle>
          {openPost && (
            <PostCard
              post={openPost}
              onLike={handleLike}
              onEdit={setEditingPost}
              onDelete={setDeletingPostId}
              onProfileClick={userId => {
                setOpenPostId(null);
                onProfileClick(userId);
              }}
            />
          )}
        </DialogContent>
      </Dialog>

      {!onCreatePost && <CreatePostDialog open={createOpen} onOpenChange={setCreateOpen} onSuccess={() => refetch()} />}

      <EditPostDialog
        open={!!editingPost}
        onOpenChange={open => !open && setEditingPost(null)}
        post={editingPost}
        onSuccess={() => {
          refetch();
          setEditingPost(null);
        }}
      />

      <AlertDialog open={!!deletingPostId} onOpenChange={open => !open && setDeletingPostId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('Usunąć ten post?')}</AlertDialogTitle>
            <AlertDialogDescription>{t('Ta operacja jest nieodwracalna.')}</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('Anuluj')}</AlertDialogCancel>
            <AlertDialogAction
              onClick={handleDeleteConfirm}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              {isDeleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {t('Usuń')}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
