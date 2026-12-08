'use client';

import { useEffect, useState } from 'react';
import { ImageOff, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { LocalUploadButton } from '@/components/shared/LocalUploadButton';
import { useToast } from '@/hooks/use-toast';
import { resolveStoredImageUrl } from '@/lib/upload';

/** Validates an image reference: empty, a local path (`/upload-data/...`), or an HTTP(S) URL. */
export function isValidImageUrl(value?: string): boolean {
  const trimmed = value?.trim();
  if (!trimmed) return true;
  if (trimmed.startsWith('/') && !trimmed.startsWith('//')) return true;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'http:' || parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

interface CoverImageFieldProps {
  value: string;
  onChange: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  alt?: string;
}

/**
 * Cover image input combining local file upload (`/api/upload`), URL input, preview, and removal.
 */
export function CoverImageField({
  value,
  onChange,
  disabled = false,
  placeholder = '/upload-data/... lub https://example.com/image.jpg',
  alt = 'Podgląd okładki artykułu',
}: CoverImageFieldProps) {
  const { toast } = useToast();
  const [broken, setBroken] = useState(false);

  useEffect(() => {
    setBroken(false);
  }, [value]);

  const resolvedUrl = resolveStoredImageUrl(value);

  return (
    <div className="space-y-3">
      {value && (
        <div className="space-y-2">
          {broken ? (
            <div className="flex aspect-[16/9] max-h-52 w-full items-center justify-center rounded-lg border bg-muted text-muted-foreground">
              <ImageOff className="h-6 w-6" />
            </div>
          ) : (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={resolvedUrl}
              alt={alt}
              className="aspect-[16/9] max-h-52 w-full rounded-lg border object-cover"
              onError={() => setBroken(true)}
            />
          )}
          {!disabled && (
            <Button type="button" variant="outline" size="sm" onClick={() => onChange('')}>
              <Trash2 className="mr-2 h-3.5 w-3.5" />
              Usuń obrazek
            </Button>
          )}
        </div>
      )}

      <Input
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        disabled={disabled}
      />

      {!disabled && (
        <LocalUploadButton
          dropzone
          accept="image/*"
          label="Prześlij obrazek z dysku"
          onComplete={(files) => {
            if (files[0]) {
              onChange(files[0].url);
              toast({ title: 'Przesłano obrazek', description: 'Nowy obrazek został ustawiony.' });
            }
          }}
          onError={(error) =>
            toast({ title: 'Błąd przesyłania', description: error.message, variant: 'destructive' })
          }
        />
      )}
    </div>
  );
}
