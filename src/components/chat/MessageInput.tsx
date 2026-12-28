import React, { useEffect, useRef, useState } from 'react';
import { FileText, Loader2, Paperclip, Send, X } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { ATTACHMENT_ACCEPT, attachmentProblem, isPhoto, MAX_ATTACHMENTS } from '@/lib/chat/attachments';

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
                // eslint-disable-next-line @next/next/no-img-element
                <img src={photoUrl} alt={file.name} className="h-16 w-16 rounded-md bg-secondary object-cover" />
            ) : (
                <div className="flex h-16 w-44 items-center gap-2 rounded-md bg-secondary px-3">
                    <FileText className="h-5 w-5 shrink-0" />
                    <span className="line-clamp-2 min-w-0 break-all text-xs font-medium">{file.name}</span>
                </div>
            )}
            <button
                type="button"
                onClick={onRemove}
                aria-label={`Usuń plik ${file.name}`}
                className="absolute right-0 top-0 grid h-6 w-6 place-items-center rounded-full border bg-background hover:bg-secondary"
            >
                <X className="h-3.5 w-3.5" />
            </button>
        </li>
    );
}

export function MessageInput({ onSendMessage }: MessageInputProps) {
    const [message, setMessage] = useState('');
    const [files, setFiles] = useState<File[]>([]);
    const [isUploading, setIsUploading] = useState(false);
    const inputRef = useRef<HTMLInputElement>(null);
    const fileRef = useRef<HTMLInputElement>(null);
    const { toast } = useToast();

    const handlePick = (event: React.ChangeEvent<HTMLInputElement>) => {
        const picked = Array.from(event.target.files ?? []);
        // Otherwise picking the same file again would change nothing.
        event.target.value = '';
        const problems = picked.map(attachmentProblem).filter((problem): problem is string => problem !== null);
        const accepted = picked.filter(file => !attachmentProblem(file));
        const free = MAX_ATTACHMENTS - files.length;
        if (accepted.length > free) problems.push(`Do jednej wiadomości możesz dodać najwyżej ${MAX_ATTACHMENTS} plików.`);
        setFiles(current => [...current, ...accepted.slice(0, free)]);
        // One notice for all: the panel shows a single toast at a time.
        if (problems.length > 0) toast({ title: 'Nie dodano wszystkich plików', description: problems.join(' '), variant: 'destructive' });
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const clean = message.trim();
        if (isUploading || (!clean && files.length === 0)) return;
        setMessage('');
        setFiles([]);
        inputRef.current?.focus();
        // The next message waits for the files, so that the two don't swap places.
        if (files.length > 0) setIsUploading(true);
        onSendMessage(clean, files)
            .catch(error => {
                setMessage(current => current || clean);
                setFiles(current => (current.length > 0 ? current : files));
                toast({
                    title: 'Nie wysłano wiadomości',
                    description: error instanceof Error ? error.message : 'Spróbuj ponownie.',
                    variant: 'destructive',
                });
            })
            .finally(() => setIsUploading(false));
    };

    return (
        <footer className="border-t bg-background p-4">
            <form onSubmit={handleSubmit}>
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
                    <input ref={fileRef} type="file" multiple hidden accept={ATTACHMENT_ACCEPT} onChange={handlePick} />
                    <Button
                        type="button"
                        variant="ghost"
                        size="icon"
                        className="shrink-0"
                        disabled={isUploading || files.length >= MAX_ATTACHMENTS}
                        onClick={() => fileRef.current?.click()}
                        aria-label="Dodaj zdjęcie lub dokument"
                    >
                        <Paperclip className="h-4 w-4" />
                    </Button>
                    <Input
                        ref={inputRef}
                        value={message}
                        onChange={e => setMessage(e.target.value)}
                        placeholder="Napisz wiadomość..."
                        autoComplete="off"
                        maxLength={4000}
                    />
                    <Button
                        type="submit"
                        size="icon"
                        className="shrink-0"
                        disabled={isUploading || (!message.trim() && files.length === 0)}
                        aria-label={isUploading ? 'Wysyłanie' : 'Wyślij wiadomość'}
                    >
                        {isUploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
                    </Button>
                </div>
            </form>
        </footer>
    );
}
