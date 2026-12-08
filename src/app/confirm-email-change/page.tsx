'use client';

import { Suspense, useEffect, useRef, useState } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { CheckCircle2, Loader2, XCircle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { AuthCard } from '@/components/auth/AuthCard';

type Status = 'loading' | 'success' | 'error';

function ConfirmEmailChange() {
  const token = useSearchParams().get('token');
  const [status, setStatus] = useState<Status>(token ? 'loading' : 'error');
  const [message, setMessage] = useState(token ? '' : 'Brak tokenu w linku.');
  // React strict mode runs effects twice in dev; the token is single-use.
  const requested = useRef(false);

  useEffect(() => {
    if (!token || requested.current) return;
    requested.current = true;

    fetch('/api/auth/confirm-email-change', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ token }),
    })
      .then(async (response) => {
        const data = await response.json();
        setStatus(response.ok ? 'success' : 'error');
        setMessage(response.ok ? data.message : data.error);
      })
      .catch(() => {
        setStatus('error');
        setMessage('Nie udało się połączyć z serwerem. Spróbuj ponownie.');
      });
  }, [token]);

  if (status === 'loading') {
    return (
      <AuthCard title="Zmiana adresu email" description="Trwa potwierdzanie nowego adresu...">
        <Loader2 className="mx-auto h-8 w-8 animate-spin text-primary" />
      </AuthCard>
    );
  }

  if (status === 'success') {
    return (
      <AuthCard
        title="Adres email zmieniony!"
        description="Od teraz logujesz się nowym adresem. Hasło pozostało bez zmian."
        footer={
          <Button asChild className="w-full h-11 font-bold text-base">
            <Link href="/login">Zaloguj się</Link>
          </Button>
        }
      >
        <CheckCircle2 className="mx-auto h-12 w-12 text-green-500" />
      </AuthCard>
    );
  }

  return (
    <AuthCard
      title="Nie udało się zmienić adresu"
      description={message}
      footer={
        <Link href="/login" className="text-sm font-semibold text-primary underline-offset-4 hover:underline">
          Wróć do logowania
        </Link>
      }
    >
      <XCircle className="mx-auto h-12 w-12 text-destructive" />
      <p className="text-center text-sm text-muted-foreground">
        Wyślij prośbę o zmianę adresu ponownie z poziomu edycji profilu w aplikacji.
      </p>
    </AuthCard>
  );
}

export default function ConfirmEmailChangePage() {
  return (
    <Suspense>
      <ConfirmEmailChange />
    </Suspense>
  );
}
