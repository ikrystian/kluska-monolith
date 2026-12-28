import { apiFetch } from '@/lib/api-client';
import type { Conversation, Message } from './types';
import { t } from '@/i18n';

async function request<T>(path: string, init?: RequestInit): Promise<T> {
    let response: Response;
    try {
        response = await apiFetch(path, {
            ...init,
            // A form names its own type, together with the boundary between its parts.
            headers: init?.body instanceof FormData ? init.headers : { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
        });
    } catch {
        throw new Error(t('Brak połączenia z internetem. Spróbuj ponownie.'));
    }
    const body = await response.json().catch(() => null);
    if (!response.ok) {
        throw new Error(body?.error || t('Coś poszło nie tak. Spróbuj ponownie.'));
    }
    return body?.data as T;
}

function messageBody(fields: Record<string, string | undefined>, files: File[]): BodyInit {
    if (files.length === 0) return JSON.stringify(fields);
    const form = new FormData();
    for (const [name, value] of Object.entries(fields)) if (value) form.append(name, value);
    for (const file of files) form.append('files', file);
    return form;
}

/** Opens (or creates) the conversation with `userId`; `text` and `files` are sent in it right away. */
export function startConversation(userId: string, text?: string, files: File[] = []) {
    return request<Conversation>('/api/conversations', {
        method: 'POST',
        body: messageBody({ userId, text }, files),
    });
}

export function postMessage(conversationId: string, text: string, files: File[] = []) {
    return request<Message>(`/api/conversations/${conversationId}/messages`, {
        method: 'POST',
        body: messageBody({ text }, files),
    });
}

export function markConversationRead(conversationId: string) {
    return request<void>(`/api/conversations/${conversationId}/read`, { method: 'POST' });
}

export function removeConversation(conversationId: string) {
    return request<void>(`/api/conversations/${conversationId}`, { method: 'DELETE' });
}
