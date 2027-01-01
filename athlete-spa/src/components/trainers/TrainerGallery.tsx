import { useState } from 'react';
import { ZoomMark } from '@/components/ui/pill';
import { ImageLightbox } from '@/components/shared/ImageLightbox';
import { resolveMediaUrl } from '@/lib/api-client';
import { t } from '@/i18n';

/** Swipeable strip of photos; tapping one opens a full-size viewer. */
export function TrainerGallery({ images, trainerName }: { images: string[]; trainerName: string }) {
  const [index, setIndex] = useState<number | null>(null);

  return (
    <>
      <div className="-mx-4 flex snap-x snap-mandatory gap-3 overflow-x-auto px-4 pb-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {images.map((url, i) => (
          <button
            key={url}
            type="button"
            onClick={() => setIndex(i)}
            aria-label={t('Powiększ zdjęcie {index} z {total}', { index: i + 1, total: images.length })}
            className="group relative h-56 w-44 shrink-0 snap-start overflow-hidden rounded-md bg-secondary press"
          >
            <img
              src={resolveMediaUrl(url)}
              alt=""
              loading="lazy"
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
            />
            <ZoomMark className="bottom-2 right-2" />
          </button>
        ))}
      </div>

      <ImageLightbox images={images} index={index} onIndexChange={setIndex} title={t('Galeria trenera {name}', { name: trainerName })} />
    </>
  );
}
