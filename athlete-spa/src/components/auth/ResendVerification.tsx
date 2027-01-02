import { useState } from 'react';
import { MailCheck } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';
import { apiFetch } from '@/lib/api-client';
import { t } from '@/i18n';

export function ResendVerification({ email }: { email: string }) {
  const [isSending, setIsSending] = useState(false);
  const { toast } = useToast();

  const resend = async () => {
    setIsSending(true);
    try {
      const response = await apiFetch('/api/auth/resend-verification', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      toast({ title: t('Wysłano'), description: data.message });
    } catch (error: any) {
      toast({ title: error.message || t('Nie udało się wysłać linku. Spróbuj ponownie.'), variant: 'destructive' });
    } finally {
      setIsSending(false);
    }
  };

  return (
    <Button type="button" variant="outline" className="w-full" onClick={resend} loading={isSending}>{!isSending && <MailCheck className="h-4 w-4" />}
      {t('Wyślij link aktywacyjny ponownie')}
    </Button>
  );
}
