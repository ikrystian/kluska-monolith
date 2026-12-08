'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import ReactCrop, { centerCrop, convertToPixelCrop, type Crop, type PixelCrop } from 'react-image-crop';
import 'react-image-crop/dist/ReactCrop.css';
import { Check, Loader2 } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';

const DEFAULT_ASPECT = 16 / 9;
const DEFAULT_MAX_OUTPUT_WIDTH = 1280;
const JPEG_QUALITY = 0.92;

interface ImageCropDialogProps {
  /** Wybrany plik; dialog jest otwarty, gdy nie jest `null`. */
  file: File | null;
  /** Proporcje kadru (szerokość / wysokość), domyślnie 16:9. */
  aspect?: number;
  /** Maksymalna szerokość wynikowego pliku w pikselach; mniejsze obrazy nie są powiększane. */
  maxOutputWidth?: number;
  title?: string;
  description?: string;
  confirmLabel?: string;
  isSubmitting?: boolean;
  onCancel: () => void;
  onConfirm: (cropped: File) => void | Promise<void>;
}

/** Wyśrodkowany kadr o zadanych proporcjach, mieszczący się wewnątrz obrazka. */
function initialCrop(width: number, height: number, aspect: number): Crop {
  const imageAspect = width / height;
  return centerCrop(
    imageAspect > aspect
      ? { unit: '%', height: 90, width: (aspect / imageAspect) * 90 }
      : { unit: '%', width: 90, height: (imageAspect / aspect) * 90 },
    width,
    height,
  );
}

/** Wycina zaznaczony fragment z oryginalnego obrazka i koduje go jako JPEG. */
function renderCroppedJpeg(
  image: HTMLImageElement,
  crop: PixelCrop,
  aspect: number,
  maxOutputWidth: number,
): Promise<Blob> {
  const scaleX = image.naturalWidth / image.width;
  const scaleY = image.naturalHeight / image.height;
  const sourceWidth = crop.width * scaleX;
  const sourceHeight = crop.height * scaleY;

  const outputWidth = Math.max(1, Math.round(Math.min(sourceWidth, maxOutputWidth)));
  const outputHeight = Math.max(1, Math.round(outputWidth / aspect));

  const canvas = document.createElement('canvas');
  canvas.width = outputWidth;
  canvas.height = outputHeight;

  const ctx = canvas.getContext('2d');
  if (!ctx) {
    return Promise.reject(new Error('Nie udało się przetworzyć obrazka.'));
  }

  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(
    image,
    crop.x * scaleX,
    crop.y * scaleY,
    sourceWidth,
    sourceHeight,
    0,
    0,
    outputWidth,
    outputHeight,
  );

  return new Promise((resolve, reject) => {
    canvas.toBlob(
      (blob) => {
        if (blob) resolve(blob);
        else reject(new Error('Nie udało się zapisać przyciętego obrazka.'));
      },
      'image/jpeg',
      JPEG_QUALITY,
    );
  });
}

/**
 * Dialog do kadrowania wybranego zdjęcia do zadanych proporcji (domyślnie 16:9).
 */
export function ImageCropDialog({
  file,
  aspect = DEFAULT_ASPECT,
  maxOutputWidth = DEFAULT_MAX_OUTPUT_WIDTH,
  title = 'Przytnij obrazek',
  description = 'Przesuń i dopasuj ramkę do proporcji 16:9.',
  confirmLabel = 'Zatwierdź kadr',
  isSubmitting = false,
  onCancel,
  onConfirm,
}: ImageCropDialogProps) {
  const imgRef = useRef<HTMLImageElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  const [crop, setCrop] = useState<Crop>();
  const [completedCrop, setCompletedCrop] = useState<PixelCrop>();
  const [isProcessing, setIsProcessing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setCrop(undefined);
    setCompletedCrop(undefined);
    setError(null);
    if (!file) {
      setSrc(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  const handleImageLoad = useCallback(
    (e: React.SyntheticEvent<HTMLImageElement>) => {
      const { width, height } = e.currentTarget;
      const next = initialCrop(width, height, aspect);
      setCrop(next);
      // onComplete nie odpali bez ruchu użytkownika, więc od razu ustawiamy wynikowy kadr.
      setCompletedCrop(convertToPixelCrop(next, width, height));
    },
    [aspect],
  );

  const isBusy = isProcessing || isSubmitting;

  const handleConfirm = async () => {
    const image = imgRef.current;
    if (!file || !image || !completedCrop) return;

    setIsProcessing(true);
    setError(null);
    try {
      const blob = await renderCroppedJpeg(image, completedCrop, aspect, maxOutputWidth);
      const baseName = file.name.replace(/\.[^.]+$/, '') || 'obrazek';
      await onConfirm(new File([blob], `${baseName}-16x9.jpg`, { type: 'image/jpeg' }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Nie udało się przetworzyć obrazka.');
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <Dialog open={file !== null} onOpenChange={(open) => !open && !isBusy && onCancel()}>
      <DialogContent className="sm:max-w-lg" onOpenAutoFocus={(e) => e.preventDefault()}>
        <DialogHeader>
          <DialogTitle className="font-headline">{title}</DialogTitle>
          <DialogDescription>{description}</DialogDescription>
        </DialogHeader>

        <div className="flex justify-center">
          {src && (
            <ReactCrop
              crop={crop}
              onChange={(_, percentCrop) => setCrop(percentCrop)}
              onComplete={setCompletedCrop}
              aspect={aspect}
              keepSelection
              ruleOfThirds
              className="max-w-full"
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                ref={imgRef}
                alt="Obrazek do przycięcia"
                src={src}
                onLoad={handleImageLoad}
                onError={() => setError('Nie udało się wczytać wybranego pliku jako obrazka.')}
                style={{ maxHeight: '55vh' }}
                className="max-w-full"
              />
            </ReactCrop>
          )}
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        <DialogFooter className="gap-2">
          <Button type="button" variant="secondary" onClick={onCancel} disabled={isBusy}>
            Anuluj
          </Button>
          <Button type="button" onClick={handleConfirm} disabled={!completedCrop || isBusy}>
            {isBusy ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <Check className="mr-2 h-4 w-4" />}
            {isSubmitting ? 'Przesyłanie...' : confirmLabel}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
