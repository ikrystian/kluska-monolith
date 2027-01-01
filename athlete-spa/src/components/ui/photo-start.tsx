import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { PhotoBackdrop } from '@/components/ui/photo-banner';

/**
 * Start aktywności u góry ekranu (bieg, jazda, wyzwanie): zdjęcie na całą
 * szerokość i jeden przycisk `primary`. Mniejsze drogi do tego samego
 * (dodanie ręczne, import) idą w `children`, pod kreską.
 */
export function PhotoStart({
  photo,
  eyebrow,
  title,
  icon: Icon,
  onClick,
  tour,
  children,
}: {
  photo: string;
  eyebrow: ReactNode;
  title: ReactNode;
  icon: LucideIcon;
  onClick: () => void;
  tour?: string;
  children?: ReactNode;
}) {
  return (
    <section data-tour={tour} className="on-photo relative isolate -mx-4 -mt-2 overflow-hidden bg-neutral-900">
      <PhotoBackdrop src={photo} eager />
      <div className="flex min-h-[18rem] flex-col justify-end px-5 pb-5 pt-16">
        <button type="button" onClick={onClick} className="group flex min-w-0 items-end justify-between gap-4 text-left">
          <span className="min-w-0">
            <span className="eyebrow block">{eyebrow}</span>
            <span className="font-poster mt-2 block pt-0.5 text-[clamp(2.5rem,14vw,4rem)]">{title}</span>
          </span>
          <span className="mb-2 grid h-14 w-14 shrink-0 place-items-center rounded-md bg-primary text-primary-foreground transition-transform group-active:scale-[0.96]">
            <Icon className="h-6 w-6" />
          </span>
        </button>
        {children && <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-white/25 pt-4">{children}</div>}
      </div>
    </section>
  );
}
