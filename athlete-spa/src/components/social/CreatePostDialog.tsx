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
import { uploadClientFiles } from '@/lib/upload';
import { useCreateDoc, useUser } from '@/lib/db-hooks';
import { useUserProfile } from '@/contexts/UserProfileContext';
import { t } from '@/i18n';

const createPostSchema = z.object({
  description: z.string().max(500, t('Opis może mieć maksymalnie 500 znaków')),
});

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
    if (file) {
      // Validate file type
      if (!file.type.startsWith('image/')) {
        toast({
          title: t('Nieprawidłowy typ pliku'),
          description: t('Wybierz plik graficzny.'),
          variant: 'destructive',
        });
        return;
      }

      // Validate file size (4MB limit)
      if (file.size > 4 * 1024 * 1024) {
        toast({
          title: t('Plik jest za duży'),
          description: t('Wybierz obraz mniejszy niż 4 MB.'),
          variant: 'destructive',
        });
        return;
      }

      setSelectedFile(file);
      const url = URL.createObjectURL(file);
      setPreviewUrl(url);
    }
  };

  const removeImage = () => {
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
      // Upload image first
      const uploadResult = await uploadClientFiles([selectedFile]);

      if (uploadResult.length === 0) {
        throw new Error('Upload failed');
      }

      const imageUrl = uploadResult[0].url; // Public /upload-data/... path

      // Create post
      await createDoc('socialPosts', {
        authorId: user.uid,
        authorNickname: authorNickname || user.name || 'Anonymous',
        authorAvatarUrl: userProfile?.avatarUrl || undefined,
        imageUrl,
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
      removeImage();
      onOpenChange(false);
      onSuccess?.();
    } catch (error) {
      console.error('Error creating post:', error);
      toast({
        title: t('Błąd'),
        description: t('Nie udało się utworzyć posta. Spróbuj ponownie.'),
        variant: 'destructive',
      });
    } finally {
      setIsUploading(false);
    }
  };

  const handleOpenChange = (newOpen: boolean) => {
    if (!newOpen && !isUploading) {
      form.reset();
      removeImage();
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
            {/* Image Upload */}
            <div className="space-y-2">
              {!previewUrl ? (
                <div className="border-2 border-dashed border-muted-foreground/25 rounded-lg p-8 text-center">
                  <input
                    type="file"
                    accept="image/*"
                    onChange={handleFileSelect}
                    className="hidden"
                    id="image-upload"
                  />
                  <label htmlFor="image-upload" className="cursor-pointer">
                    <Upload className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
                    <p className="text-sm text-muted-foreground">
                      {t('Kliknij, aby dodać zdjęcie')}
                    </p>
                    <p className="text-xs text-muted-foreground mt-1">
                      {t('PNG, JPG do 4 MB')}
                    </p>
                  </label>
                </div>
              ) : (
                <div className="relative">
                  <img
                    src={previewUrl}
                    alt={t('Podgląd')}
                    className="w-full h-48 object-cover rounded-lg"
                  />
                  <Button
                    type="button"
                    variant="destructive"
                    size="sm"
                    className="absolute top-2 right-2"
                    onClick={removeImage}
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
                {isUploading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                {isUploading ? t('Tworzenie...') : t('Utwórz post')}
              </Button>
            </div>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
}