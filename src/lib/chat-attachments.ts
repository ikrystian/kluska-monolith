import { rm } from 'fs/promises';
import path from 'path';
import { extensionOf, MAX_ATTACHMENT_SIZE, MAX_ATTACHMENTS } from '@/lib/chat/attachments';
import { ChatError } from '@/lib/chat-error';
import { UnreadableImageError, withoutHiddenData } from '@/lib/media-metadata';
import { privateFolder } from '@/lib/private-uploads';
import { detectMedia, storeUpload, UPLOAD_DIR } from '@/lib/upload-storage';

/**
 * Photos and documents sent in a chat. They are kept in the private folder of
 * the conversation (`upload-data/private/<conversationId>/`), so only signed
 * links open them, and those are handed out with the messages to the two people
 * who talk (lib/private-uploads).
 */

const MAX_NAME_LENGTH = 120;

export interface StoredAttachment {
  url: string;
  name: string;
  size: number;
  type: string;
}

/** An accepted file that is not on the disk yet. */
export interface PreparedAttachment {
  content: Buffer;
  extension: string;
  name: string;
  type: string;
}

type Signature = (content: Buffer) => boolean;

const startsWith = (bytes: string): Signature => content => content.toString('latin1', 0, bytes.length) === bytes;
/** Office Open XML and OpenDocument files are both ZIP archives. */
const isZip = startsWith('PK\x03\x04');
/** Word, Excel and PowerPoint before 2007. */
const isLegacyOffice = startsWith('\xd0\xcf\x11\xe0\xa1\xb1\x1a\xe1');
const isPdf: Signature = content => content.subarray(0, 1024).includes('%PDF-');
/** UTF-16 is full of zero bytes, but says so at the start. */
const isText: Signature = content =>
  startsWith('\xff\xfe')(content) || startsWith('\xfe\xff')(content) || !content.subarray(0, 8192).includes(0);

const OOXML = 'application/vnd.openxmlformats-officedocument';
const ODF = 'application/vnd.oasis.opendocument';

const DOCUMENTS: Record<string, { type: string; matches: Signature }> = {
  pdf: { type: 'application/pdf', matches: isPdf },
  doc: { type: 'application/msword', matches: isLegacyOffice },
  docx: { type: `${OOXML}.wordprocessingml.document`, matches: isZip },
  xls: { type: 'application/vnd.ms-excel', matches: isLegacyOffice },
  xlsx: { type: `${OOXML}.spreadsheetml.sheet`, matches: isZip },
  ppt: { type: 'application/vnd.ms-powerpoint', matches: isLegacyOffice },
  pptx: { type: `${OOXML}.presentationml.presentation`, matches: isZip },
  odt: { type: `${ODF}.text`, matches: isZip },
  ods: { type: `${ODF}.spreadsheet`, matches: isZip },
  odp: { type: `${ODF}.presentation`, matches: isZip },
  rtf: { type: 'application/rtf', matches: startsWith('{\\rtf') },
  txt: { type: 'text/plain', matches: isText },
  csv: { type: 'text/csv', matches: isText },
};

/** The name as shown to the other person: no folders or control characters, the extension survives shortening. */
export function cleanFileName(name: string): string {
  const clean = (name.split(/[\\/]/).pop() ?? '')
    // Direction marks could make `exe.pdf` out of `fdp.exe`.
    .replace(/[\u0000-\u001f\u007f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '')
    .trim();
  if (clean.length <= MAX_NAME_LENGTH) return clean || 'plik';
  const extension = extensionOf(clean);
  return `${clean.slice(0, MAX_NAME_LENGTH - extension.length - 2)}….${extension}`;
}

/** Checks one file by what is in it, not by what it claims to be. */
export async function prepareAttachment(content: Buffer, rawName: string): Promise<PreparedAttachment> {
  const name = cleanFileName(rawName);
  if (content.length === 0) throw new ChatError(400, `Plik „${name}” jest pusty.`);
  if (content.length > MAX_ATTACHMENT_SIZE) throw new ChatError(413, `Plik „${name}” jest za duży (maks. 10 MB).`);

  const media = detectMedia(content);
  if (media?.kind === 'image') {
    try {
      const clean = await withoutHiddenData(content, media);
      return { content: clean, extension: media.extension, name, type: `image/${media.extension === 'jpg' ? 'jpeg' : media.extension}` };
    } catch (error) {
      if (!(error instanceof UnreadableImageError)) throw error;
      throw new ChatError(415, `Nie udało się odczytać zdjęcia „${name}”.`);
    }
  }

  const extension = extensionOf(name);
  const document = Object.hasOwn(DOCUMENTS, extension) ? DOCUMENTS[extension] : undefined;
  if (!document?.matches(content)) {
    throw new ChatError(415, `Nie można wysłać pliku „${name}”. Wyślij zdjęcie (JPG, PNG, WebP, GIF) albo dokument (PDF, Word, Excel, PowerPoint, TXT, CSV).`);
  }
  return { content, extension, name, type: document.type };
}

/** All are checked before any is stored, so a refused message leaves nothing behind. */
export async function prepareAttachments(files: File[]): Promise<PreparedAttachment[]> {
  if (files.length > MAX_ATTACHMENTS) {
    throw new ChatError(400, `Do jednej wiadomości możesz dodać najwyżej ${MAX_ATTACHMENTS} plików.`);
  }
  const tooLarge = files.find(file => file.size > MAX_ATTACHMENT_SIZE);
  if (tooLarge) throw new ChatError(413, `Plik „${cleanFileName(tooLarge.name)}” jest za duży (maks. 10 MB).`);

  const prepared: PreparedAttachment[] = [];
  for (const file of files) prepared.push(await prepareAttachment(Buffer.from(await file.arrayBuffer()), file.name));
  return prepared;
}

export async function storeAttachments(conversationId: string, prepared: PreparedAttachment[]): Promise<StoredAttachment[]> {
  const stored: StoredAttachment[] = [];
  for (const { content, extension, name, type } of prepared) {
    const url = await storeUpload(content, extension, privateFolder(conversationId));
    stored.push({ url, name, size: content.length, type });
  }
  return stored;
}

/** Removes everything that was sent in the conversation. */
export async function deleteAttachments(conversationId: string): Promise<void> {
  if (!/^[a-f\d]{24}$/.test(conversationId)) return;
  await rm(path.join(/* turbopackIgnore: true */ UPLOAD_DIR, privateFolder(conversationId)), { recursive: true, force: true });
}
