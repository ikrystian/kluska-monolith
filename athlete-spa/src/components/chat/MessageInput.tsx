import React, { useEffect, useRef, useState } from 'react';
import toast from 'react-hot-toast';
import { FileText, Loader2, Paperclip, Send, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ATTACHMENT_ACCEPT, isPhoto, MAX_ATTACHMENTS, prepareAttachment } from '@/lib/chat/attachments';
import { haptic } from '@/lib/haptics';
import { t } from '@/i18n';

const MAX_LENGTH = 4000;

interface MessageInputProps {
  /** Rejects when sending failed; the text and files are then put back. */
  onSendMessage: (text: string, files?: File[]) => Promise<void>;
}

function PickedFile({ file, onRemove }: { file: File; onRemove: () => void }) {
  const [photoUrl, setPhotoUrl] = useState<string>();
  useEffect(() => {
    if (!isPhoto(file)) return;
    const url = URL.createObjectURL(file);
    setPhotoUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);

  return (
    <li className="relative shrink-0 pr-2 pt-2">
      {isPhoto(file) ? (
        <img src={photoUrl} alt={file.name} className="h-16 w-16 rounded-xl bg-secondary object-cover" />
      ) : (
        <div className="flex h-16 w-40 items-center gap-2 rounded-xl bg-secondary px-3">
          <FileText className="h-5 w-5 shrink-0 text-primary" />
          <span className="line-clamp-2 min-w-0 break-all text-xs font-medium">{file.name}</span>
        </div>
      )}
      <button
        type="button"
        onClick={onRemove}
        aria-label={t('Usuń plik {name}', { name: file.name })}
        className="absolute right-0 top-0 grid h-7 w-7 place-items-center rounded-full border border-border bg-card press"
      >
        <X className="h-3.5 w-3.5" />
      </button>
    </li>
  );
}

export function MessageInput({ onSendMessage }: MessageInputProps) {
  const [message, setMessage] = useState('');
  const [files, setFiles] = useState<File[]>([]);
  const [isPreparing, setIsPreparing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const isBusy = isPreparing || isUploading;

  const handlePick = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(event.target.files ?? []);
    // Otherwise picking the same file again would change nothing.
    event.target.value = '';
    if (picked.length === 0) return;

    const free = MAX_ATTACHMENTS - files.length;
    if (picked.length > free) {
      toast.error(t('Do jednej wiadomości możesz dodać najwyżej {max} plików.', { max: MAX_ATTACHMENTS }), { id: 'chat-files' });
    }
    setIsPreparing(true);
    try {
      // One at a time: a decoded photo takes tens of megabytes of memory.
      for (const file of picked.slice(0, free)) {
        try {
          const ready = await prepareAttachment(file);
          setFiles(current => [...current, ready]);
        } catch (error) {
          toast.error(error instanceof Error ? error.message : t('Nie udało się dodać pliku.'));
        }
      }
    } finally {
      setIsPreparing(false);
    }
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const clean = message.trim();
    if (isBusy || (!clean && files.length === 0)) return;
    haptic('tap');
    setMessage('');
    setFiles([]);
    inputRef.current?.focus();
    // The next message waits for the files, so that the two don't swap places.
    if (files.length > 0) setIsUploading(true);
    onSendMessage(clean, files)
      .catch(error => {
        setMessage(current => current || clean);
        setFiles(current => (current.length > 0 ? current : files));
        toast.error(error instanceof Error ? error.message : t('Nie udało się wysłać wiadomości.'), { id: 'chat-send' });
      })
      .finally(() => setIsUploading(false));
  };

  return (
    <footer data-tour="chat-input" className="shrink-0 border-t border-border/60 bg-background/95 px-3 py-2 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
      <form onSubmit={handleSubmit} className="mx-auto max-w-3xl">
        {files.length > 0 && (
          <ul className="mb-2 flex gap-1 overflow-x-auto">
            {files.map((file, index) => (
              <PickedFile
                key={`${file.name}-${file.size}-${index}`}
                file={file}
                onRemove={() => setFiles(current => current.filter(f => f !== file))}
              />
            ))}
          </ul>
        )}
        <div className="flex items-center gap-2">
          <input ref={fileRef} type="file" multiple hidden accept={ATTACHMENT_ACCEPT} onChange={e => void handlePick(e)} />
          <Button
            type="button"
            variant="ghost"
            size="icon"
            disabled={isBusy || files.length >= MAX_ATTACHMENTS}
            onClick={() => fileRef.current?.click()}
            aria-label={t('Dodaj zdjęcie lub dokument')}
            className="h-11 w-11 shrink-0 rounded-2xl press"
          >
            {isPreparing ? <Loader2 className="h-5 w-5 animate-spin" /> : <Paperclip className="h-5 w-5" />}
          </Button>
          <input
            ref={inputRef}
            type="text"
            value={message}
            onChange={e => setMessage(e.target.value)}
            placeholder={t('Napisz wiadomość…')}
            autoComplete="off"
            enterKeyHint="send"
            maxLength={MAX_LENGTH}
            className="h-11 min-w-0 flex-1 rounded-2xl border border-border/70 bg-card px-4 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none focus:ring-1 focus:ring-primary"
          />
          <Button
            type="submit"
            size="icon"
            disabled={isBusy || (!message.trim() && files.length === 0)}
            aria-label={isUploading ? t('Wysyłanie') : t('Wyślij wiadomość')}
            className="h-11 w-11 shrink-0 rounded-2xl press"
          >
            {isUploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          </Button>
        </div>
      </form>
    </footer>
  );
}
