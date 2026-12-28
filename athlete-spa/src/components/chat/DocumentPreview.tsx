import { lazy, Suspense, useEffect, useState } from 'react';
import { Download, FileWarning, Loader2 } from 'lucide-react';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { toAbsoluteMediaUrl } from '@/lib/api-client';
import { downloadUrl, extensionOf, formatFileSize, openDownload } from '@/lib/chat/attachments';
import { decodeText, parseCsv, readSheets, wordToPage, type SheetTable } from '@/lib/chat/document-content';
import type { Attachment } from '@/lib/chat/types';
import { t } from '@/i18n';

const PdfPages = lazy(() => import('./PdfPages'));

type Content =
  | { kind: 'pdf'; data: ArrayBuffer }
  | { kind: 'page'; html: string }
  | { kind: 'sheets'; sheets: SheetTable[] }
  | { kind: 'text'; text: string };

async function loadContent({ url, name }: Attachment, signal: AbortSignal): Promise<Content> {
  const response = await fetch(toAbsoluteMediaUrl(url), { signal });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  const data = await response.arrayBuffer();
  switch (extensionOf(name)) {
    case 'pdf':
      return { kind: 'pdf', data };
    case 'docx':
      return { kind: 'page', html: await wordToPage(data) };
    case 'xlsx':
      return { kind: 'sheets', sheets: await readSheets(data) };
    case 'csv':
      return { kind: 'sheets', sheets: [parseCsv(name, decodeText(data))] };
    default:
      return { kind: 'text', text: decodeText(data) };
  }
}

function Loading() {
  return (
    <div className="grid h-full place-items-center">
      <Loader2 className="h-7 w-7 animate-spin text-muted-foreground" aria-label={t('Wczytywanie dokumentu…')} />
    </div>
  );
}

function Sheets({ sheets }: { sheets: SheetTable[] }) {
  const [active, setActive] = useState(0);
  const sheet = sheets[active];
  return (
    <div className="flex h-full flex-col">
      {sheets.length > 1 && (
        <div className="flex shrink-0 gap-2 overflow-x-auto p-3">
          {sheets.map(({ name }, index) => (
            <button
              key={name}
              type="button"
              aria-pressed={index === active}
              onClick={() => setActive(index)}
              className="press h-9 shrink-0 rounded-full bg-secondary px-4 text-xs font-semibold aria-pressed:bg-primary aria-pressed:text-primary-foreground"
            >
              {name}
            </button>
          ))}
        </div>
      )}
      <div className="min-h-0 flex-1 overflow-auto overscroll-contain bg-white text-black">
        <table className="border-collapse text-xs">
          <tbody>
            {sheet?.rows.map((row, r) => (
              <tr key={r}>
                {row.map((cell, c) => (
                  <td key={c} className="min-w-14 max-w-72 whitespace-pre-wrap border border-neutral-300 px-2 py-1 align-top">
                    {cell}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {sheet?.isCut && <p className="p-3 text-xs text-neutral-600">{t('To tylko początek arkusza. Pobierz plik, aby zobaczyć całość.')}</p>}
      </div>
    </div>
  );
}

/** A document from the chat shown inside the app: PDF, DOCX, XLSX, CSV and TXT. */
export default function DocumentPreview({ attachment, onClose }: { attachment: Attachment; onClose: () => void }) {
  const [content, setContent] = useState<Content | null>(null);
  const [failed, setFailed] = useState(false);
  // Only the address matters: the polled message list brings a new object every few seconds.
  const { url, name, size, type } = attachment;

  useEffect(() => {
    const abort = new AbortController();
    setContent(null);
    setFailed(false);
    loadContent({ url, name, size, type }, abort.signal)
      .then(loaded => !abort.signal.aborted && setContent(loaded))
      .catch(error => {
        if (abort.signal.aborted) return;
        console.error('Document preview failed:', error);
        setFailed(true);
      });
    return () => abort.abort();
  }, [url, name, size, type]);

  return (
    <Dialog open onOpenChange={open => !open && onClose()}>
      <DialogContent className="inset-0 flex h-[100dvh] max-h-none max-w-none flex-col gap-0 overflow-hidden rounded-none p-0 pb-[env(safe-area-inset-bottom)] pt-[env(safe-area-inset-top)] [&>span:first-child]:hidden [&>button:last-child]:top-[calc(0.75rem+env(safe-area-inset-top))]">
        <header className="flex min-h-[3.75rem] shrink-0 items-center gap-2 border-b border-border/60 pl-4 pr-14">
          <div className="min-w-0 flex-1">
            <DialogTitle className="truncate text-sm">{name}</DialogTitle>
            <DialogDescription className="text-[11px]">{formatFileSize(size)}</DialogDescription>
          </div>
          <a
            href={downloadUrl(attachment)}
            target="_blank"
            rel="noopener noreferrer"
            onClick={event => openDownload(event, attachment)}
            aria-label={t('Pobierz {name}', { name })}
            className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-secondary press"
          >
            <Download className="h-4 w-4" />
          </a>
        </header>

        <div className="min-h-0 flex-1">
          {failed ? (
            <div className="grid h-full place-items-center p-6 text-center">
              <div>
                <FileWarning className="mx-auto h-10 w-10 text-muted-foreground" />
                <p className="mt-3 text-sm font-semibold">{t('Nie udało się pokazać tego dokumentu')}</p>
                <p className="mt-1 text-xs text-muted-foreground">{t('Możesz go pobrać i otworzyć w innej aplikacji.')}</p>
              </div>
            </div>
          ) : !content ? (
            <Loading />
          ) : content.kind === 'pdf' ? (
            <Suspense fallback={<Loading />}>
              <PdfPages data={content.data} onError={() => setFailed(true)} />
            </Suspense>
          ) : content.kind === 'page' ? (
            // The document comes from another person: `sandbox` lets nothing in it run.
            <iframe sandbox="" srcDoc={content.html} title={name} className="h-full w-full border-0 bg-white" />
          ) : content.kind === 'sheets' ? (
            <Sheets sheets={content.sheets} />
          ) : (
            <pre className="h-full overflow-auto overscroll-contain whitespace-pre-wrap break-words p-4 font-mono text-[13px] leading-relaxed">
              {content.text}
            </pre>
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
