import { lazy, Suspense, useState } from 'react';
import { Download, Eye, FileSpreadsheet, FileText } from '@/components/icons';
import { ZoomMark } from '@/components/ui/pill';
import { ImageLightbox } from '@/components/shared/ImageLightbox';
import { resolveMediaUrl } from '@/lib/api-client';
import { canPreview, downloadUrl, extensionOf, formatFileSize, isPhoto, openDownload } from '@/lib/chat/attachments';
import type { Attachment } from '@/lib/chat/types';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';

const DocumentPreview = lazy(() => import('./DocumentPreview'));

interface MessageAttachmentsProps {
  attachments: Attachment[];
  /** On the signed-in user's own bubble, which has the brand colour. */
  isMe: boolean;
  /** Still being sent: there is nothing to open yet. */
  pending?: boolean;
}

/** Photos and documents of one message. */
export function MessageAttachments({ attachments, isMe, pending }: MessageAttachmentsProps) {
  const [photoIndex, setPhotoIndex] = useState<number | null>(null);
  const [preview, setPreview] = useState<Attachment | null>(null);
  const photos = attachments.filter(isPhoto);
  const documents = attachments.filter(a => !isPhoto(a));

  return (
    <div className="space-y-1.5">
      {photos.length > 0 && (
        // Fixed sizes, so that a loading photo doesn't move the conversation.
        <div className={cn('grid w-64 max-w-full gap-1', photos.length > 1 && 'grid-cols-2')}>
          {photos.map((photo, index) => (
            <button
              key={photo.url}
              type="button"
              disabled={pending}
              onClick={() => setPhotoIndex(index)}
              aria-label={t('Otwórz zdjęcie {name}', { name: photo.name })}
              className={cn(
                'press-card relative overflow-hidden rounded-xl bg-black/10',
                photos.length > 1 && !(photos.length % 2 === 1 && index === 0) ? 'aspect-square' : 'col-span-full aspect-[4/3]'
              )}
            >
              <img src={resolveMediaUrl(photo.url)} alt="" loading="lazy" className="h-full w-full object-cover" />
              {!pending && <ZoomMark />}
            </button>
          ))}
        </div>
      )}

      {documents.map(document => {
        const Icon = ['xls', 'xlsx', 'ods', 'csv'].includes(extensionOf(document.name)) ? FileSpreadsheet : FileText;
        const previewable = canPreview(document);
        const label = (
          <>
            <Icon className="h-6 w-6 shrink-0" />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[13px] font-semibold underline underline-offset-2">{document.name}</span>
              <span className={cn('flex items-center gap-1 text-[11px]', isMe ? 'text-primary-foreground/75' : 'text-muted-foreground')}>
                {formatFileSize(document.size)}
                {previewable && !pending && (
                  <>
                    <span aria-hidden>·</span> <Eye className="h-3 w-3" /> {t('Podgląd')}
                  </>
                )}
              </span>
            </span>
          </>
        );
        const labelClass = 'flex min-h-12 min-w-0 flex-1 items-center gap-2.5 px-2.5 py-2 text-left';
        const link = {
          href: downloadUrl(document),
          target: '_blank',
          rel: 'noopener noreferrer',
          onClick: (event: React.MouseEvent) => openDownload(event, document),
        };

        return (
          <div key={document.url} className={cn('flex w-64 max-w-full items-center rounded-xl', isMe ? 'bg-black/10' : 'bg-background/60')}>
            {pending ? (
              <div className={labelClass}>{label}</div>
            ) : (
              <>
                {previewable ? (
                  <button type="button" onClick={() => setPreview(document)} className={cn(labelClass, 'press')}>
                    {label}
                  </button>
                ) : (
                  <a {...link} className={cn(labelClass, 'press')}>
                    {label}
                  </a>
                )}
                <a {...link} aria-label={t('Pobierz {name}', { name: document.name })} className="grid h-12 w-11 shrink-0 place-items-center press">
                  <Download className="h-4 w-4" />
                </a>
              </>
            )}
          </div>
        );
      })}

      <ImageLightbox images={photos.map(p => p.url)} index={photoIndex} onIndexChange={setPhotoIndex} title={t('Zdjęcia z rozmowy')} />
      {preview && (
        <Suspense fallback={null}>
          <DocumentPreview attachment={preview} onClose={() => setPreview(null)} />
        </Suspense>
      )}
    </div>
  );
}
