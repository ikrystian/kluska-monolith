'use client';

import type { ReactNode } from 'react';
import hotToast, { type ToastOptions } from 'react-hot-toast';

/**
 * The one way to show a message; `react-hot-toast` only draws it.
 *
 * The title says what happened ("Bieg zapisany", "Nie udało się zapisać
 * biegu"), without a full stop or "Sukces"; the description is for what to do
 * next. `success` and `destructive` add the icon.
 */
export interface ToastInput {
  title?: ReactNode;
  description?: ReactNode;
  variant?: 'default' | 'success' | 'destructive' | (string & {});
  duration?: number;
  /** A repeated message with the same id replaces the one on screen. */
  id?: string;
  /** Button at the end of the message, e.g. "Cofnij"; it closes the message too. */
  action?: { label: string; onClick: () => void };
}

const asText = (node: ReactNode): string =>
  typeof node === 'string' || typeof node === 'number' ? String(node) : '';

function body(title: ReactNode, description: ReactNode) {
  const head = asText(title);
  const sub = asText(description);
  if (head && sub) {
    return (
      <span className="flex flex-col gap-0.5">
        <span className="font-semibold leading-snug">{head}</span>
        <span className="text-sm leading-snug opacity-90">{sub}</span>
      </span>
    );
  }
  return head || sub;
}

export function toast({ title, description, variant, duration, id: fixedId, action }: ToastInput) {
  const options: ToastOptions = { ...(duration != null && { duration }), ...(fixedId && { id: fixedId }) };
  const text = body(title, description);
  const message: Parameters<typeof hotToast>[0] = action
    ? shown => (
        <span className="flex items-center gap-3">
          <span className="min-w-0 flex-1">{text}</span>
          <button
            type="button"
            className="press hit shrink-0 font-semibold text-primary"
            onClick={() => {
              hotToast.dismiss(shown.id);
              action.onClick();
            }}
          >
            {action.label}
          </button>
        </span>
      )
    : text;
  const show = variant === 'destructive' ? hotToast.error : variant === 'success' ? hotToast.success : hotToast;
  const id = show(message, options);

  return {
    id,
    dismiss: () => hotToast.dismiss(id),
    update: ({ title: nextTitle, description: nextDescription }: ToastInput) =>
      hotToast(body(nextTitle ?? title, nextDescription ?? description), { ...options, id }),
  };
}

export function useToast() {
  return {
    toast,
    dismiss: (toastId?: string) => hotToast.dismiss(toastId),
  };
}
