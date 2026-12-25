'use client';

import { useEffect, useRef, useState } from 'react';
import { Loader2, Share2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { useToast } from '@/hooks/use-toast';
import { blobToBase64, SHARE_SIZES } from '@/lib/share-canvas';
import {
  instagramShareErrorCode,
  isInstagramInstalled,
  isInstagramShareAvailable,
  shareImageToInstagram,
} from '@/lib/instagram-share';
import { t } from '@/i18n';

interface ShareStoryDialogProps {
  open: boolean;
  onClose: () => void;
  description: string;
  /** What the picture shows, for its alt text. */
  name: string;
  /** Draws the 9:16 picture. Keep its identity stable: a new function redraws the preview. */
  render: () => Promise<Blob>;
}

const { width, height } = SHARE_SIZES.story;

/** Preview of an Instagram Story made in the app, with the button that hands it over. */
export function ShareStoryDialog({ open, onClose, description, name, render }: ShareStoryDialogProps) {
  const { toast } = useToast();
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);
  const [isRendering, setIsRendering] = useState(false);
  const [isSharing, setIsSharing] = useState(false);
  const [installed, setInstalled] = useState<boolean | null>(null);
  const imageRef = useRef<Blob | null>(null);

  const nativeAvailable = isInstagramShareAvailable();

  useEffect(() => {
    if (!open) return;
    setInstalled(null);
    void isInstagramInstalled().then(setInstalled);
  }, [open]);

  useEffect(() => {
    if (!open) {
      setPreviewUrl(null);
      imageRef.current = null;
      return;
    }

    let cancelled = false;
    let url: string | null = null;
    setIsRendering(true);
    render()
      .then(blob => {
        if (cancelled) return;
        imageRef.current = blob;
        url = URL.createObjectURL(blob);
        setPreviewUrl(url);
      })
      .catch(error => {
        if (cancelled) return;
        console.error('Error rendering a share image:', error);
        toast({ title: t('Błąd'), description: t('Nie udało się przygotować obrazka.'), variant: 'destructive' });
      })
      .finally(() => {
        if (!cancelled) setIsRendering(false);
      });

    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
    // toast is stable enough; re-rendering the card on its identity change would flicker the preview
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, render]);

  const handleShare = async () => {
    const image = imageRef.current;
    if (!image) return;

    setIsSharing(true);
    try {
      await shareImageToInstagram('story', await blobToBase64(image));
      onClose();
    } catch (error) {
      const code = instagramShareErrorCode(error);
      console.error('Error sharing to Instagram:', error);
      toast({
        title: code === 'NOT_INSTALLED' ? t('Brak Instagrama') : t('Nie udało się udostępnić'),
        description:
          code === 'NOT_INSTALLED'
            ? t('Zainstaluj aplikację Instagram, aby udostępnić obrazek.')
            : t('Instagram nie przyjął obrazka. Spróbuj ponownie.'),
        variant: 'destructive',
      });
    } finally {
      setIsSharing(false);
    }
  };

  const canShare = nativeAvailable && installed === true && !isRendering && !!previewUrl;

  return (
    <Dialog open={open} onOpenChange={next => { if (!next && !isSharing) onClose(); }}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="font-headline">{t('Udostępnij jako Story')}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="mx-auto w-full max-w-[14rem]" style={{ aspectRatio: `${width} / ${height}` }}>
          {previewUrl && !isRendering ? (
            <img
              src={previewUrl}
              alt={t('Podgląd story: {name}', { name })}
              className="h-full w-full rounded-xl border border-border/60 object-contain"
            />
          ) : (
            <Skeleton className="h-full w-full rounded-xl" />
          )}
        </div>

        {!nativeAvailable ? (
          <p className="text-center text-xs text-muted-foreground">
            {t('Udostępnianie na Instagramie działa w aplikacji mobilnej na Androidzie.')}
          </p>
        ) : installed === false ? (
          <p className="text-center text-xs text-muted-foreground">{t('Nie znaleziono aplikacji Instagram na tym urządzeniu.')}</p>
        ) : null}

        <DialogFooter className="gap-2">
          <Button type="button" variant="secondary" onClick={onClose} disabled={isSharing}>
            {t('Anuluj')}
          </Button>
          <Button type="button" onClick={handleShare} disabled={!canShare || isSharing}>
            {isSharing ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Share2 className="mr-2 h-4 w-4" />}
            {t('Udostępnij')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
