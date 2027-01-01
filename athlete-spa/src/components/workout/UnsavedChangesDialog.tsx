import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { t } from '@/i18n';

interface UnsavedChangesDialogProps {
    open: boolean;
    onConfirm: () => void;
    onCancel: () => void;
    onSaveDraft: () => void;
}

export function UnsavedChangesDialog({
    open,
    onConfirm,
    onCancel,
    onSaveDraft,
}: UnsavedChangesDialogProps) {
    return (
        <ConfirmDialog
            open={open}
            onOpenChange={(next) => !next && onCancel()}
            title={t('Niezapisane zmiany')}
            description={t('Masz niezapisane zmiany w formularzu. Co chcesz zrobić?')}
            confirmLabel={t('Zapisz jako szkic')}
            destructive={false}
            onConfirm={onSaveDraft}
            extra={{ label: t('Odrzuć zmiany'), destructive: true, onClick: onConfirm }}
            cancelLabel={t('Wróć do edycji')}
        />
    );
}
