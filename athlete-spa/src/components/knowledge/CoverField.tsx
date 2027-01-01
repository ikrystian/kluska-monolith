import { useEffect, useRef, useState } from 'react';
import { ImageOff, ImagePlus, Loader2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { resolveMediaUrl } from '@/lib/api-client';
import { resolveStoredImageUrl, uploadClientFiles } from '@/lib/upload';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';

interface CoverFieldProps {
  value: string;
  onChange: (value: string) => void;
  onUploadingChange: (uploading: boolean) => void;
  invalid?: boolean;
}

/** Cover of an article: a photo from the phone, or the address of one on the web. */
export function CoverField({ value, onChange, onUploadingChange, invalid }: CoverFieldProps) {
  const { toast } = useToast();
  const fileRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);
  const [broken, setBroken] = useState(false);
  const isUploaded = value.startsWith('/');

  useEffect(() => setBroken(false), [value]);

  const upload = async (file: File) => {
    setUploading(true);
    onUploadingChange(true);
    try {
      const [uploaded] = await uploadClientFiles([file]);
      if (uploaded) onChange(uploaded.url);
    } catch (error) {
      toast({ title: t('Nie udało się dodać zdjęcia'), description: error instanceof Error ? error.message : undefined, variant: 'destructive' });
    } finally {
      setUploading(false);
      onUploadingChange(false);
    }
  };

  return (
    <div className="space-y-2">
      {value && !invalid && (
        <div className="relative aspect-[16/9] max-h-64 w-full overflow-hidden rounded-xl bg-secondary">
          {broken ? (
            <div className="grid h-full place-items-center content-center gap-2 text-sm text-muted-foreground">
              <ImageOff className="h-5 w-5" />
              {t('Nie widać tu zdjęcia')}
            </div>
          ) : (
            <img src={resolveMediaUrl(resolveStoredImageUrl(value))} alt={t('Okładka artykułu')} onError={() => setBroken(true)} className="h-full w-full object-cover" />
          )}
        </div>
      )}

      <div className="flex gap-2">
        <Button type="button" variant="secondary" className="flex-1" disabled={uploading} onClick={() => fileRef.current?.click()}>
          {uploading ? <Loader2 className="animate-spin" /> : <ImagePlus />}
          {uploading ? t('Przesyłanie...') : value ? t('Zmień zdjęcie') : t('Dodaj zdjęcie')}
        </Button>
        {value && (
          <Button type="button" variant="secondary" size="icon" className="h-12 w-12 shrink-0" disabled={uploading} onClick={() => onChange('')} aria-label={t('Usuń zdjęcie')}>
            <Trash2 />
          </Button>
        )}
      </div>

      {/* The path of an uploaded file says nothing to the author. */}
      {!isUploaded && (
        <Input
          value={value}
          onChange={event => onChange(event.target.value)}
          inputMode="url"
          autoCapitalize="off"
          autoComplete="off"
          placeholder={t('albo wklej adres zdjęcia')}
          aria-label={t('Adres zdjęcia')}
          aria-invalid={invalid}
          className={cn(invalid && 'border-destructive')}
        />
      )}
      {!value && <p className="text-xs text-muted-foreground">{t('Bez okładki artykuł dostanie losowe zdjęcie.')}</p>}

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void upload(file);
        }}
      />
    </div>
  );
}
