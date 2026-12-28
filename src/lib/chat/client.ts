import type { Conversation, Message } from './types';

export const CONVERSATIONS_KEY = '/api/conversations';
export const messagesKey = (conversationId: string) => `/api/conversations/${conversationId}/messages`;

/** SWR fetcher for the chat routes (`{ data }` envelope). */
export async function chatFetcher<T>(url: string): Promise<T> {
    const response = await fetch(url);
    if (!response.ok) throw new Error(`Failed to fetch ${url}: ${response.statusText}`);
    return (await response.json()).data as T;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
    let response: Response;
    try {
        response = await fetch(path, {
            ...init,
            // A form names its own type, together with the boundary between its parts.
            headers: init?.body instanceof FormData ? init.headers : { 'Content-Type': 'application/json', ...(init?.headers ?? {}) },
        });
    } catch {
        throw new Error('Brak połączenia z internetem. Spróbuj ponownie.');
    }
    const body = await response.json().catch(() => null);
    if (!response.ok) throw new Error(body?.error || 'Coś poszło nie tak. Spróbuj ponownie.');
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
export const startConversation = (userId: string, text?: string, files: File[] = []) =>
    request<Conversation>('/api/conversations', { method: 'POST', body: messageBody({ userId, text }, files) });

export const postMessage = (conversationId: string, text: string, files: File[] = []) =>
    request<Message>(`/api/conversations/${conversationId}/messages`, { method: 'POST', body: messageBody({ text }, files) });

export const markConversationRead = (conversationId: string) =>
    request<void>(`/api/conversations/${conversationId}/read`, { method: 'POST' });

export const removeConversation = (conversationId: string) =>
    request<void>(`/api/conversations/${conversationId}`, { method: 'DELETE' });
