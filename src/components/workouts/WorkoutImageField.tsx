'use client';

import { useEffect, useState } from 'react';
import { ImageOff, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ImageCropDialog } from '@/components/shared/ImageCropDialog';
import { LocalUploadButton } from '@/components/shared/LocalUploadButton';
import { useToast } from '@/hooks/use-toast';
import { resolveStoredImageUrl, uploadClientFiles } from '@/lib/upload';

const WORKOUT_IMAGE_ASPECT = 16 / 9;

interface WorkoutImageFieldProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
}

/**
 * Pole uploadu okładki treningu z obowiązkowym kadrowaniem do proporcji 16:9.
 */
export function WorkoutImageField({
  value,
  onChange,
  disabled = false,
}: WorkoutImageFieldProps) {
  const { toast } = useToast();
  const [imageToCrop, setImageToCrop] = useState<File | null>(null);
  const [isUploading, setIsUploading] = useState(false);
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    setBroken(false);
  }, [value]);

  const handleSelectFiles = (files: File[]) => {
    const file = files[0];
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      toast({
        title: 'Nieobsługiwany plik',
        description: 'Wybierz plik graficzny (np. JPG, PNG, WebP).',
        variant: 'destructive',
      });
      return;
    }
    setImageToCrop(file);
  };

  const handleCropConfirm = async (croppedFile: File) => {
    setIsUploading(true);
    try {
      const [uploaded] = await uploadClientFiles([croppedFile]);
      if (!uploaded) {
        throw new Error('Serwer nie zwrócił adresu przesłanego obrazka.');
      }
      onChange(uploaded.url);
      setImageToCrop(null);
      toast({
        title: 'Przesłano obrazek',
        description: 'Obrazek został przycięty do 16:9 i zapisany.',
      });
    } catch (error) {
      toast({
        title: 'Błąd przesyłania',
        description: error instanceof Error ? error.message : 'Nie udało się przesłać obrazka.',
        variant: 'destructive',
      });
    } finally {
      setIsUploading(false);
    }
  };

  const resolvedUrl = resolveStoredImageUrl(value);

  return (
    <div className="space-y-3">
      {value ? (
        <div className="space-y-3">
          <div className="relative aspect-video w-full max-w-md overflow-hidden rounded-lg border bg-muted">
            {broken ? (
              <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                <ImageOff className="h-6 w-6" />
              </div>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={resolvedUrl}
                alt="Podgląd obrazka treningu"
                className="h-full w-full object-cover"
                onError={() => setBroken(true)}
              />
            )}
          </div>
          {!disabled && (
            <div className="flex flex-wrap gap-2">
              <LocalUploadButton
                accept="image/*"
                label="Zmień obrazek"
                disabled={disabled || isUploading}
                onSelect={handleSelectFiles}
                onError={(error) =>
                  toast({ title: 'Błąd przesyłania', description: error.message, variant: 'destructive' })
                }
                className="w-auto"
              />
              <Button
                type="button"
                variant="outline"
                disabled={disabled || isUploading}
                onClick={() => onChange('')}
              >
                <Trash2 className="mr-2 h-4 w-4" />
                Usuń obrazek
              </Button>
            </div>
          )}
        </div>
      ) : (
        <LocalUploadButton
          dropzone
          accept="image/*"
          label="Wybierz obrazek (16:9)"
          disabled={disabled || isUploading}
          onSelect={handleSelectFiles}
          onError={(error) =>
            toast({ title: 'Błąd przesyłania', description: error.message, variant: 'destructive' })
          }
        />
      )}

      <ImageCropDialog
        file={imageToCrop}
        aspect={WORKOUT_IMAGE_ASPECT}
        title="Przytnij obrazek treningu"
        description="Dopasuj kadr do proporcji 16:9."
        confirmLabel="Zapisz obrazek"
        isSubmitting={isUploading}
        onCancel={() => setImageToCrop(null)}
        onConfirm={handleCropConfirm}
      />
    </div>
  );
}
