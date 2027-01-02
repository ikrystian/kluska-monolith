import { useEffect, useRef, useState } from 'react';
import { getDocument, PDFWorker, type PDFDocumentProxy } from 'pdfjs-dist/legacy/build/pdf.mjs';
// Bundled as a plain .js file: not every server knows the type of .mjs.
import PdfWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker';
import { Loader2 } from '@/components/icons';
import { t } from '@/i18n';

/** Fonts a PDF may leave out, and decoders for scans. Each is fetched only when a document needs it. */
const RESOURCES = import.meta.glob<string>(
  [
    '/node_modules/pdfjs-dist/standard_fonts/*.{pfb,ttf}',
    '/node_modules/pdfjs-dist/wasm/{jbig2,openjpeg,qcms_bg}.wasm',
  ],
  { query: '?url', import: 'default' }
);

class BundledResources {
  async fetch({ filename }: { filename: string }): Promise<Uint8Array> {
    const path = Object.keys(RESOURCES).find(key => key.endsWith(`/${filename}`));
    if (!path) throw new Error(`Not bundled: ${filename}`);
    const response = await fetch(await RESOURCES[path]());
    if (!response.ok) throw new Error(`${filename}: ${response.status}`);
    return new Uint8Array(await response.arrayBuffer());
  }
}

/** One page, drawn only while it is near the screen: a long document would not fit in a phone's memory. */
function PdfPage({ pdf, number, defaultRatio }: { pdf: PDFDocumentProxy; number: number; defaultRatio: number }) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [isNear, setIsNear] = useState(false);
  const [ratio, setRatio] = useState(defaultRatio);

  useEffect(() => {
    const observer = new IntersectionObserver(([entry]) => setIsNear(entry.isIntersecting), { rootMargin: '800px 0px' });
    observer.observe(boxRef.current!);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    const box = boxRef.current;
    if (!isNear || !box) return;
    const canvas = document.createElement('canvas');
    let cancel: (() => void) | undefined;
    let isCurrent = true;

    void (async () => {
      const page = await pdf.getPage(number);
      if (!isCurrent) return;
      const natural = page.getViewport({ scale: 1 });
      setRatio(natural.width / natural.height);
      // Sharper than the screen, so that zooming in still reads well.
      const density = Math.min(3, Math.max(2, window.devicePixelRatio || 1));
      const viewport = page.getViewport({ scale: (box.clientWidth * density) / natural.width });
      canvas.width = Math.floor(viewport.width);
      canvas.height = Math.floor(viewport.height);
      canvas.className = 'h-full w-full';
      const task = page.render({ canvas, viewport });
      cancel = () => task.cancel();
      await task.promise;
      if (isCurrent) box.replaceChildren(canvas);
    })().catch(error => {
      if (isCurrent) console.error(`PDF page ${number} failed:`, error);
    });

    return () => {
      isCurrent = false;
      cancel?.();
      canvas.remove();
      canvas.width = 0;
    };
  }, [pdf, number, isNear]);

  return (
    <div
      ref={boxRef}
      role="img"
      aria-label={t('Strona {number}', { number })}
      style={{ aspectRatio: ratio }}
      className="mx-auto w-full max-w-3xl bg-white shadow-sm"
    />
  );
}

export default function PdfPages({ data, onError }: { data: ArrayBuffer; onError: () => void }) {
  const [document, setDocument] = useState<{ pdf: PDFDocumentProxy; ratio: number } | null>(null);
  const onErrorRef = useRef(onError);
  onErrorRef.current = onError;

  useEffect(() => {
    let isCurrent = true;
    const port = new PdfWorker();
    // The published types say `null` where any worker is accepted.
    const worker = new PDFWorker({ port: port as unknown as null });
    // A copy: the bytes are handed over to the worker.
    const task = getDocument({ data: new Uint8Array(data.slice(0)), worker, BinaryDataFactory: BundledResources, useWorkerFetch: false });
    void (async () => {
      const pdf = await task.promise;
      const { width, height } = (await pdf.getPage(1)).getViewport({ scale: 1 });
      if (isCurrent) setDocument({ pdf, ratio: width / height });
    })().catch(error => {
      if (!isCurrent) return;
      console.error('PDF failed:', error);
      onErrorRef.current();
    });
    return () => {
      isCurrent = false;
      setDocument(null);
      void task
        .destroy()
        .catch(() => undefined)
        .finally(() => {
          worker.destroy();
          port.terminate();
        });
    };
  }, [data]);

  if (!document) {
    return (
      <div className="grid h-full place-items-center">
        <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" aria-label={t('Wczytywanie dokumentu…')} />
      </div>
    );
  }
  return (
    <div className="h-full space-y-2 overflow-auto overscroll-contain bg-neutral-500/20 p-2">
      {Array.from({ length: document.pdf.numPages }, (_, index) => (
        <PdfPage key={index} pdf={document.pdf} number={index + 1} defaultRatio={document.ratio} />
      ))}
    </div>
  );
}
