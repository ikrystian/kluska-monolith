import { Capacitor } from '@capacitor/core';
import { Browser } from '@capacitor/browser';
import { toAbsoluteMediaUrl } from '@/lib/api-client';
import { preparePhoto } from '@/lib/upload';
import { formatNumber, msg, t, tv } from '@/i18n';
import type { Attachment } from './types';

/** The server has the same limits (src/lib/chat-attachments.ts). */
export const MAX_ATTACHMENTS = 5;
const MAX_ATTACHMENT_SIZE = 10 * 1024 * 1024;

const PHOTO_TYPES = /^image\/(jpeg|png|webp|gif|avif|hei[cf])$/;
const DOCUMENT_EXTENSIONS = ['pdf', 'doc', 'docx', 'xls', 'xlsx', 'ppt', 'pptx', 'odt', 'ods', 'odp', 'rtf', 'txt', 'csv'];

/** For `<input accept>`. */
export const ATTACHMENT_ACCEPT = ['image/*', ...DOCUMENT_EXTENSIONS.map(ext => `.${ext}`)].join(',');

export const isPhoto = ({ type }: { type: string }) => type.startsWith('image/');

export const extensionOf = (name: string) => /\.([a-z\d]+)$/i.exec(name)?.[1].toLowerCase() ?? '';

/** Documents the app can show itself; the others can only be downloaded. */
export const canPreview = ({ name }: Pick<Attachment, 'name'>) => ['pdf', 'docx', 'xlsx', 'txt', 'csv'].includes(extensionOf(name));

/** A picked file ready to be sent; throws with a message for the user when it can't be. */
export async function prepareAttachment(file: File): Promise<File> {
  const photo = PHOTO_TYPES.test(file.type);
  if (!photo && !DOCUMENT_EXTENSIONS.includes(extensionOf(file.name))) {
    throw new Error(t('Nie można wysłać pliku „{name}”. Wybierz zdjęcie albo dokument (PDF, Word, Excel, PowerPoint, TXT, CSV).', { name: file.name }));
  }
  // Checked once a photo is scaled down: straight from the camera it can weigh more.
  const ready = photo ? await preparePhoto(file) : file;
  if (ready.size > MAX_ATTACHMENT_SIZE) {
    throw new Error(t('Plik „{name}” jest za duży. Limit to 10 MB.', { name: file.name }));
  }
  if (ready.size === 0) throw new Error(t('Plik „{name}” jest pusty.', { name: file.name }));
  return ready;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${formatNumber(bytes / 1024 / 1024, { maximumFractionDigits: 1 })} MB`;
}

const PHOTO_SUMMARY = msg('📷 Zdjęcie');

/** What the conversation list says about a message without text; the server writes the same. */
export function attachmentSummary(attachments: Pick<Attachment, 'name' | 'type'>[] = []): string {
  const document = attachments.find(a => !isPhoto(a));
  if (document) return `📎 ${document.name}`;
  return attachments.length > 0 ? PHOTO_SUMMARY : '';
}

/** The last message in the app's language: only the server's own words are translated. */
export const lastMessageLabel = (text: string) => (text === PHOTO_SUMMARY ? tv('📷 Zdjęcie') : text);

export function downloadUrl({ url, name }: Attachment): string {
  const absolute = toAbsoluteMediaUrl(url);
  return `${absolute}${absolute.includes('?') ? '&' : '?'}download=${encodeURIComponent(name)}`;
}

/** For a click on a download link: the Android WebView can't download, the system browser can. */
export function openDownload(event: { preventDefault(): void }, attachment: Attachment) {
  if (!Capacitor.isNativePlatform()) return;
  event.preventDefault();
  void Browser.open({ url: downloadUrl(attachment) });
}
