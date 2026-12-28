import React from 'react';
import { FileText } from 'lucide-react';
import { isPhoto as isPhotoFile } from '@/lib/chat/attachments';
import type { Attachment } from '@/lib/chat/types';

/** Photos and documents of one message; each opens in a new tab (what the browser can't show, it downloads). */
export function MessageAttachments({ attachments, pending }: { attachments: Attachment[]; pending?: boolean }) {
    return (
        <div className="mb-1 space-y-2">
            {attachments.map(file => {
                const isPhoto = isPhotoFile(file);
                const canOpen = isPhoto || /\.(pdf|txt)$/i.test(file.name);
                return (
                    <a
                        key={file.url}
                        // Still being sent: there is nothing to open yet.
                        href={pending ? undefined : canOpen ? file.url : `${file.url}&download=${encodeURIComponent(file.name)}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="block"
                    >
                        {isPhoto ? (
                            // A signed link from our own server: the image optimizer could not open it.
                            // eslint-disable-next-line @next/next/no-img-element
                            <img src={file.url} alt={file.name} loading="lazy" className="h-48 w-64 max-w-full rounded-md object-cover" />
                        ) : (
                            <span className="flex items-center gap-2 text-sm font-medium underline underline-offset-2">
                                <FileText className="h-5 w-5 shrink-0" />
                                <span className="min-w-0 break-all">{file.name}</span>
                            </span>
                        )}
                    </a>
                );
            })}
        </div>
    );
}
