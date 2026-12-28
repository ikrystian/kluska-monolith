'use client';

import { useState, type FormEvent } from 'react';
import { signOut } from 'next-auth/react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';

async function post(path: string, body: unknown, token?: string) {
  const response = await fetch(path, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || 'Nie udało się usunąć konta. Spróbuj ponownie.');
  return data;
}

export function DeleteAccountForm() {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmed, setConfirmed] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { token } = await post('/api/auth/token', { email: email.trim(), password });
      await post('/api/account/delete', { confirm: 'DELETE', password }, token);
      setDone(true);
      // This browser may also hold a session of the account that no longer exists.
      await signOut({ redirect: false }).catch(() => undefined);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Nie udało się usunąć konta. Spróbuj ponownie.');
    } finally {
      setBusy(false);
    }
  };

  if (done) {
    return (
      <p role="status" className="rounded-lg bg-muted p-4 text-center font-semibold">
        Konto i zapisane na nim dane zostały usunięte.
      </p>
    );
  }

  return (
    <form onSubmit={submit} className="grid gap-4">
      <div className="grid gap-2">
        <Label htmlFor="email">E-mail</Label>
        <Input id="email" type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} disabled={busy} />
      </div>
      <div className="grid gap-2">
        <Label htmlFor="password">Hasło</Label>
        <Input id="password" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} disabled={busy} />
      </div>
      <div className="flex items-start gap-2">
        <Checkbox id="confirm" checked={confirmed} onCheckedChange={value => setConfirmed(value === true)} disabled={busy} className="mt-0.5" />
        <Label htmlFor="confirm" className="cursor-pointer text-sm font-normal leading-snug">
          Rozumiem, że konto i dane znikną na stałe.
        </Label>
      </div>
      {error && <p role="alert" className="text-sm font-medium text-destructive">{error}</p>}
      <Button type="submit" variant="destructive" disabled={busy || !confirmed}>
        {busy && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        Usuń konto na stałe
      </Button>
    </form>
  );
}
