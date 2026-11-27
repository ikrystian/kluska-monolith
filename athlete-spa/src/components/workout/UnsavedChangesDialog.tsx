import React from 'react';
import {
    AlertDialog,
    AlertDialogContent,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogAction,
    AlertDialogCancel,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Save } from 'lucide-react';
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
        <AlertDialog open={open} onOpenChange={(val) => !val && onCancel()}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>{t('Niezapisane zmiany')}</AlertDialogTitle>
                    <AlertDialogDescription>
                        {t('Masz niezapisane zmiany w formularzu. Co chcesz zrobić?')}
                    </AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter className="flex-col gap-2">
                    <AlertDialogCancel onClick={onCancel}>{t('Wróć do edycji')}</AlertDialogCancel>
                    <Button variant="secondary" onClick={onSaveDraft}>
                        <Save className="h-4 w-4 mr-2" />
                        {t('Zapisz jako szkic')}
                    </Button>
                    <Button variant="destructive" onClick={onConfirm}>
                        {t('Odrzuć zmiany')}
                    </Button>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
