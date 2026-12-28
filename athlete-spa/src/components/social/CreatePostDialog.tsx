'use client';

import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Upload, X, Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Textarea } from '@/components/ui/textarea';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Form, FormControl, FormField, FormItem, FormMessage } from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import { UnreadablePhotoError, uploadClientFiles } from '@/lib/upload';
import { createVideoPoster, UnplayableVideoError } from '@/lib/video-poster';
import { useCreateDoc, useUser } from '@/lib/db-hooks';
import { useUserProfile } from '@/contexts/UserProfileContext';
import { t } from '@/i18n';

const createPostSchema = z.object({
  description: z.string().max(500, t('Opis może mieć maksymalnie 500 znaków')),
});

const MAX_IMAGE_MB = 4;
const MAX_VIDEO_MB = 100;
/** What /api/upload stores; MOV is what iPhones record. */
const VIDEO_TYPES = ['video/mp4', 'video/webm', 'video/quicktime'];

type CreatePostFormValues = z.infer<typeof createPostSchema>;

interface CreatePostDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  authorNickname?: string;
  onSuccess?: () => void;
}

export function CreatePostDialog({ open, onOpenChange, authorNickname, onSuccess }: CreatePostDialogProps) {
  const { toast } = useToast();
  const { user } = useUser();
  const { userProfile } = useUserProfile();
  const { createDoc } = useCreateDoc();
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isUploading, setIsUploading] = useState(false);

  const form = useForm<CreatePostFormValues>({
    resolver: zodResolver(createPostSchema),
    defaultValues: {
      description: '',
    },
  });

  const handleFileSelect = (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    // Lets the same file be picked again after it was removed.
    event.target.value = '';
    if (file) {
      const isVideo = VIDEO_TYPES.includes(file.type);
      // Validate file type
      if (!isVideo && !file.type.startsWith('image/')) {
        toast({
          title: t('Nieprawidłowy typ pliku'),
          description: t('Wybierz zdjęcie albo film MP4, MOV lub WebM.'),
          variant: 'destructive',
        });
        return;
      }

      if (file.size > (isVideo ? MAX_VIDEO_MB : MAX_IMAGE_MB) * 1024 * 1024) {
        toast({
          title: t('Plik jest za duży'),
          description: isVideo
            ? t('Wybierz film mniejszy niż {size} MB.', { size: MAX_VIDEO_MB })
            : t('Wybierz obraz mniejszy niż 4 MB.'),
          variant: 'destructive',
        });
        return;
      }

      setSelectedFile(file);
      const url = URL.createObjectURL(file);
      setPreviewUrl(url);
    }
  };

  const removeMedia = () => {
    setSelectedFile(null);
    if (previewUrl) {
      URL.revokeObjectURL(previewUrl);
      setPreviewUrl(null);
    }
  };

  const onSubmit = async (data: CreatePostFormValues) => {
    if (!selectedFile || !user) return;

    setIsUploading(true);

    try {
      // Upload the media first; a video also gets a cover frame when one can be captured.
      const isVideo = selectedFile.type.startsWith('video/');
      const poster = isVideo ? await createVideoPoster(selectedFile) : null;
      const [media, cover] = await uploadClientFiles(poster ? [selectedFile, poster] : [selectedFile]);
      if (!media) throw new Error('Upload failed');

      // Create post
      await createDoc('socialPosts', {
        authorId: user.uid,
        authorNickname: authorNickname || user.name || 'Anonymous',
        authorAvatarUrl: userProfile?.avatarUrl || undefined,
        ...(isVideo ? { videoUrl: media.url, imageUrl: cover?.url } : { imageUrl: media.url }),
        description: data.description,
        likes: [],
        likesCount: 0,
      });

      toast({
        title: t('Sukces!'),
        description: t('Twój post został utworzony.'),
      });

      // Reset form
      form.reset();
      removeMedia();
      onOpenChange(false);
      onSuccess?.();
    } catch (error) {
      console.error('Error creating post:', error);
      toast({
        title: t('Błąd'),
        description:
          error instanceof UnplayableVideoError
            ? t('Nie można odtworzyć tego filmu. Zapisz go jako MP4 (H.264) i spróbuj ponownie.')
            : error instanceof UnreadablePhotoError
              ? error.message
              : t('Nie udało się utworzyć posta. Spróbuj ponownie.'),
        variant: 'destructive',
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen && !isUploading) {
      form.reset();
      removeMedia();
    }
    onOpenChange(newOpen);
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent >
        <DialogHeader>
          <DialogTitle>{t('Utwórz nowy post')}</DialogTitle>
          <DialogDescription>
            {t('Podziel się chwilą z treningu ze społecznością.')}
          </DialogDescription>
        </DialogHeader>

        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
            {/* Photo or video */}
            <div className="space-y-2">
              {!previewUrl ? (
                <div className="rounded-2xl bg-secondary text-center">
                  <input
                    type="file"
                    accept={['image/*', ...VIDEO_TYPES].join(',')}
                    onChange={handleFileSelect}
                    className="hidden"
                    id="image-upload"
                  />
                  <label htmlFor="image-upload" className="block cursor-pointer px-6 py-10">
                    <Upload className="mx-auto mb-3 h-7 w-7 text-primary" />
                    <p className="text-[15px] font-semibold">
                      {t('Kliknij, aby dodać zdjęcie lub film')}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {t('Zdjęcie do 4 MB, film do {size} MB', { size: MAX_VIDEO_MB })}
                    </p>
                  </label>
                </div>
              ) : (
                <div className="relative">
                  {selectedFile?.type.startsWith('video/') ? (
                    <video
                      src={previewUrl}
                      aria-label={t('Podgląd')}
                      className="h-64 w-full rounded-2xl bg-black object-contain"
                      controls
                      muted
                      playsInline
                    />
                  ) : (
                    <img
                      src={previewUrl}
                      alt={t('Podgląd')}
                      className="max-h-72 w-full rounded-2xl bg-secondary object-contain"
                    />
                  )}
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    className="absolute top-2 right-2"
                    aria-label={t('Usuń')}
                    disabled={isUploading}
                    onClick={removeMedia}
                  >
                    <X className="h-4 w-4" />
                  </Button>
                </div>
              )}
            </div>

            {/* Description */}
            <FormField
              control={form.control}
              name="description"
              render={({ field }) => (
                <FormItem>
                  <FormControl>
                    <Textarea
                      placeholder={t('Napisz opis...')}
                      className="resize-none"
                      rows={3}
                      {...field}
                    />
                  </FormControl>
                  <div className="text-xs text-muted-foreground text-right">
                    {field.value?.length || 0}/500
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Submit Button */}
            <div className="flex justify-end gap-2">
              <Button
                type="button"
                variant="outline"
                onClick={() => handleOpenChange(false)}
                disabled={isUploading}
              >
                {t('Anuluj')}
              </Button>
              <Button
                type="submit"
                disabled={!selectedFile || isUploading}
              >
                {isUploading && <Loader2 className="h-4 w-4 animate-spin" />}
                {isUploading ? t('Tworzenie...') : t('Utwórz post')}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}