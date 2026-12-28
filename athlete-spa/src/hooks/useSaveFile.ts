import { useState } from 'react';
import { useToast } from '@/hooks/use-toast';
import { deliverTextFile } from '@/lib/file-export';
import { t } from '@/i18n';

interface TextFile {
  name: string;
  text: string;
  type: string;
}

/** Prepares a file, hands it to the user and tells them where it went. */
export function useSaveFile() {
  const { toast } = useToast();
  const [isSaving, setIsSaving] = useState(false);

  const save = async (prepare: () => Promise<TextFile>) => {
    if (isSaving) return;
    setIsSaving(true);
    try {
      const { name, text, type } = await prepare();
      const delivery = await deliverTextFile(name, text, type);
      if (!delivery) throw new Error('No way to hand over the file');
      if (delivery === 'file') toast({ title: t('Pobrano plik z danymi') });
      if (delivery === 'clipboard') {
        toast({
          title: t('Skopiowano dane do schowka'),
          description: t('Wklej je do notatki lub wiadomości, aby je zachować.'),
        });
      }
    } catch (error) {
      console.error('Saving a file failed:', error);
      toast({ title: t('Nie udało się pobrać danych'), variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  };

  return { save, isSaving };
}
