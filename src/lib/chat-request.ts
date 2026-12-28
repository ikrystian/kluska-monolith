import { ChatError } from '@/lib/chat-error';
import type { RequestUser } from '@/lib/api-auth';
import { prepareAttachments, type PreparedAttachment } from '@/lib/chat-attachments';
import { clientIp } from '@/lib/request-meta';
import { refuseUpload } from '@/lib/usage-limits';

export interface MessageRequest {
  userId: string;
  text: string;
  attachments: PreparedAttachment[];
}

/**
 * What a chat POST carries: JSON with `text`, or multipart/form-data with
 * `text` and repeated `files` when something is attached. `userId` names the
 * other person when the message opens a conversation.
 */
export async function readMessageRequest(request: Request, user: RequestUser): Promise<MessageRequest> {
  if (!request.headers.get('content-type')?.startsWith('multipart/form-data')) {
    const body = await request.json().catch(() => null);
    return { userId: String(body?.userId ?? ''), text: typeof body?.text === 'string' ? body.text : '', attachments: [] };
  }

  const form = await request.formData().catch(() => null);
  if (!form) throw new ChatError(400, 'Nie udało się odczytać przesłanych plików.');
  const field = (name: string) => {
    const value = form.get(name);
    return typeof value === 'string' ? value : '';
  };
  const files = form.getAll('files').filter((entry): entry is File => typeof entry !== 'string');
  if (files.length > 0 && refuseUpload(user, clientIp(request.headers), files.map(file => file.size))) {
    throw new ChatError(429, 'Osiągnięto godzinny limit wysyłania plików. Spróbuj ponownie później.');
  }
  return { userId: field('userId'), text: field('text'), attachments: await prepareAttachments(files) };
}
