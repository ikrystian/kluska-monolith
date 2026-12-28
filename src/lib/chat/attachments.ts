import type { Attachment } from './types';

/** What may be sent in a chat; shared by the panel and the server (lib/chat-attachments). */

export const MAX_ATTACHMENT_SIZE = 10 * 1024 * 1024;
export const MAX_ATTACHMENTS = 5;

const PHOTO_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];
const DOCUMENT_EXTENSIONS = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp', 'rtf', 'txt', 'csv'];

/** For `<input accept>`. */
export const ATTACHMENT_ACCEPT = [...PHOTO_TYPES, ...DOCUMENT_EXTENSIONS.map(ext => `.${ext}`)].join(',');

export const isPhoto = ({ type }: { type: string }) => type.startsWith('image/');

export const extensionOf = (name: string) => /\.([a-z\d]+)$/i.exec(name)?.[1].toLowerCase() ?? '';

/** Why the picked file can't be sent, or `null` when it can. The server also looks inside. */
export function attachmentProblem(file: File): string | null {
    if (!PHOTO_TYPES.includes(file.type) && !DOCUMENT_EXTENSIONS.includes(extensionOf(file.name))) {
        return `Nie można wysłać pliku „${file.name}”. Wybierz zdjęcie (JPG, PNG, WebP, GIF) albo dokument (PDF, Word, Excel, PowerPoint, TXT, CSV).`;
    }
    if (file.size > MAX_ATTACHMENT_SIZE) return `Plik „${file.name}” jest za duży (maks. 10 MB).`;
    if (file.size === 0) return `Plik „${file.name}” jest pusty.`;
    return null;
}

/** What the conversation list and the notification say about a message without text. */
export function attachmentSummary(attachments: Pick<Attachment, 'name' | 'type'>[] = []): string {
    const document = attachments.find(file => !isPhoto(file));
    if (document) return `📎 ${document.name}`;
    return attachments.length > 0 ? '📷 Zdjęcie' : '';
}
