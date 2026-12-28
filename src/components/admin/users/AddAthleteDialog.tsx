'use client';

import { useState } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Copy, Loader2, RefreshCw, UserPlus } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { z } from 'zod';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from '@/components/ui/dialog';
import { Form, FormControl, FormDescription, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { AdminRequestError, createAdminRecord } from '@/lib/admin/client';

const NO_TRAINER = 'none';

const schema = z.object({
  name: z.string().trim().min(1, 'Imię jest wymagane.'),
  email: z.string().trim().email('Nieprawidłowy format adresu email.'),
  password: z.string().min(8, 'Hasło musi mieć co najmniej 8 znaków.'),
  trainerId: z.string(),
});

type FormValues = z.infer<typeof schema>;

const EMPTY: FormValues = { name: '', email: '', password: '', trainerId: NO_TRAINER };

/** Bez znaków łatwych do pomylenia (0/O, 1/l/I), bo hasło bywa przepisywane ręcznie. */
const PASSWORD_CHARS = 'abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const generatePassword = () =>
  Array.from(crypto.getRandomValues(new Uint32Array(12)), (value) => PASSWORD_CHARS[value % PASSWORD_CHARS.length]).join('');

interface AddAthleteDialogProps {
  trainers: { id: string; name: string }[];
  onCreated: () => void;
}

/** Zakłada konto sportowca; po utworzeniu pokazuje dane logowania, bo hasła nie da się później odczytać. */
export function AddAthleteDialog({ trainers, onCreated }: AddAthleteDialogProps) {
  const { toast } = useToast();
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState<{ name: string; email: string; password: string } | null>(null);
  const form = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: EMPTY });
  const saving = form.formState.isSubmitting;

  const handleOpenChange = (next: boolean) => {
    if (saving) return;
    if (next) {
      form.reset(EMPTY);
      setCreated(null);
    }
    setOpen(next);
  };

  const submit = async ({ trainerId, ...values }: FormValues) => {
    try {
      const saved = await createAdminRecord('users', {
        ...values,
        role: 'athlete',
        ...(trainerId === NO_TRAINER ? {} : { trainerId }),
      });
      setCreated({ name: saved.name, email: saved.email, password: values.password });
      onCreated();
    } catch (error) {
      if (error instanceof AdminRequestError && error.status === 409) {
        form.setError('email', { message: 'Użytkownik z tym adresem e-mail już istnieje.' });
        return;
      }
      toast({
        title: 'Nie udało się dodać sportowca',
        description: error instanceof Error ? error.message : 'Spróbuj ponownie.',
        variant: 'destructive',
      });
    }
  };

  const copyCredentials = async () => {
    if (!created) return;
    try {
      await navigator.clipboard.writeText(`E-mail: ${created.email}\nHasło: ${created.password}`);
      toast({ title: 'Skopiowano dane logowania' });
    } catch {
      toast({ title: 'Nie udało się skopiować', description: 'Zaznacz i skopiuj dane ręcznie.', variant: 'destructive' });
    }
  };

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        <Button>
          <UserPlus className="mr-2 h-4 w-4" /> Dodaj sportowca
        </Button>
      </DialogTrigger>
      <DialogContent>
        {created ? (
          <>
            <DialogHeader>
              <DialogTitle>Konto utworzone</DialogTitle>
              <DialogDescription>
                Przekaż te dane osobie: {created.name}. Aplikacja nie wysyła ich e-mailem, a po zamknięciu okna hasła nie
                da się już odczytać.
              </DialogDescription>
            </DialogHeader>
            <dl className="space-y-2 rounded-md border bg-muted/40 p-4 text-sm">
              <div>
                <dt className="text-muted-foreground">E-mail</dt>
                <dd className="select-all break-all font-medium">{created.email}</dd>
              </div>
              <div>
                <dt className="text-muted-foreground">Hasło</dt>
                <dd className="select-all break-all font-mono font-medium">{created.password}</dd>
              </div>
            </dl>
            <DialogFooter className="gap-2">
              <Button type="button" variant="outline" onClick={copyCredentials}>
                <Copy className="mr-2 h-4 w-4" /> Kopiuj dane
              </Button>
              <Button type="button" onClick={() => setOpen(false)}>
                Gotowe
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            <DialogHeader>
              <DialogTitle>Dodaj sportowca</DialogTitle>
              <DialogDescription>Konto będzie od razu aktywne, bez potwierdzania adresu e-mail.</DialogDescription>
            </DialogHeader>
            <Form {...form}>
              <form onSubmit={form.handleSubmit(submit)} className="space-y-4" noValidate>
                <FormField
                  control={form.control}
                  name="name"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Imię i nazwisko</FormLabel>
                      <FormControl>
                        <Input autoComplete="off" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="email"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Email</FormLabel>
                      <FormControl>
                        <Input type="email" autoComplete="off" {...field} />
                      </FormControl>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="password"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Hasło</FormLabel>
                      <div className="flex gap-2">
                        <FormControl>
                          <Input autoComplete="off" className="font-mono" {...field} />
                        </FormControl>
                        <Button
                          type="button"
                          variant="outline"
                          onClick={() => form.setValue('password', generatePassword(), { shouldValidate: true })}
                        >
                          <RefreshCw className="mr-2 h-4 w-4" /> Wygeneruj
                        </Button>
                      </div>
                      <FormDescription>Co najmniej 8 znaków.</FormDescription>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <FormField
                  control={form.control}
                  name="trainerId"
                  render={({ field }) => (
                    <FormItem>
                      <FormLabel>Trener prowadzący</FormLabel>
                      <Select onValueChange={field.onChange} value={field.value}>
                        <FormControl>
                          <SelectTrigger>
                            <SelectValue />
                          </SelectTrigger>
                        </FormControl>
                        <SelectContent>
                          <SelectItem value={NO_TRAINER}>Bez trenera</SelectItem>
                          {trainers.map((trainer) => (
                            <SelectItem key={trainer.id} value={trainer.id}>
                              {trainer.name}
                            </SelectItem>
                          ))}
                        </SelectContent>
                      </Select>
                      <FormMessage />
                    </FormItem>
                  )}
                />
                <DialogFooter className="gap-2">
                  <Button type="button" variant="secondary" disabled={saving} onClick={() => setOpen(false)}>
                    Anuluj
                  </Button>
                  <Button type="submit" disabled={saving}>
                    {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    Dodaj sportowca
                  </Button>
                </DialogFooter>
              </form>
            </Form>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
