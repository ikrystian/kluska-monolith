import type { ReactNode } from 'react';
import { Loader2 } from '@/components/icons';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { t } from '@/i18n';

interface ConfirmDialogProps {
  /** Controlled use; leave out together with `onOpenChange` when there is a `trigger`. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
  /** Button that opens the dialog. */
  trigger?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  confirmLabel: ReactNode;
  /** `null` leaves the button out, when `extra` is the way back. */
  cancelLabel?: ReactNode;
  onConfirm: () => void;
  /** When backing out is a choice of its own; otherwise closing is enough. */
  onCancel?: () => void;
  /** Red confirm button: something is deleted or lost. On by default. */
  destructive?: boolean;
  /** The action is running: both buttons are locked. */
  busy?: boolean;
  /** Keep the dialog open after confirming; the caller closes it when done. */
  keepOpen?: boolean;
  /** A third way out, between confirming and cancelling (leave without saving). */
  extra?: { label: ReactNode; onClick: () => void; destructive?: boolean };
  children?: ReactNode;
}

/** "Na pewno?" before something that cannot be undone. */
export function ConfirmDialog({
  open,
  onOpenChange,
  trigger,
  title,
  description,
  confirmLabel,
  cancelLabel = t('Anuluj'),
  onConfirm,
  onCancel,
  destructive = true,
  busy,
  keepOpen,
  extra,
  children,
}: ConfirmDialogProps) {
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      {trigger && <AlertDialogTrigger asChild>{trigger}</AlertDialogTrigger>}
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {description && <AlertDialogDescription>{description}</AlertDialogDescription>}
        </AlertDialogHeader>
        {children}
        <AlertDialogFooter>
          {cancelLabel !== null && (
            <AlertDialogCancel disabled={busy} onClick={onCancel}>
              {cancelLabel}
            </AlertDialogCancel>
          )}
          {extra && (
            <AlertDialogAction variant="secondary" className={extra.destructive ? 'text-destructive' : undefined} disabled={busy} onClick={extra.onClick}>
              {extra.label}
            </AlertDialogAction>
          )}
          <AlertDialogAction
            variant={destructive ? 'destructive' : 'default'}
            disabled={busy}
            onClick={event => {
              if (keepOpen) event.preventDefault();
              onConfirm();
            }}
          >
            {busy && <Loader2 className="animate-spin" />}
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
