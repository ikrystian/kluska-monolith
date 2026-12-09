'use client';

import { useEffect, useState } from 'react';
import { Ghost, Settings, Snowflake } from 'lucide-react';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Switch } from '@/components/ui/switch';
import { useToast } from '@/hooks/use-toast';

interface AppSettings {
  halloweenEnabled: boolean;
  snowEnabled: boolean;
}

const SEASONAL_THEMES = [
  {
    key: 'halloweenEnabled' as const,
    id: 'halloween-enabled',
    title: 'Halloween',
    icon: Ghost,
    description:
      'Nakładka z nietoperzami, duchami i dyniami w aplikacji sportowca. Wyświetla się wyłącznie w dniach 20.10 – 1.11 każdego roku — poza tym okresem jest ukryta, niezależnie od tego ustawienia.',
    enabledMessage: 'Motyw Halloween został włączony.',
    disabledMessage: 'Motyw Halloween został wyłączony.',
  },
  {
    key: 'snowEnabled' as const,
    id: 'snow-enabled',
    title: 'Śnieg',
    icon: Snowflake,
    description:
      'Nakładka z padającym śniegiem w aplikacji sportowca. Wyświetla się przez cały czas, gdy przełącznik jest włączony.',
    enabledMessage: 'Efekt śniegu został włączony.',
    disabledMessage: 'Efekt śniegu został wyłączony.',
  },
];

export default function AdminSettingsPage() {
  const { toast } = useToast();
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [savingKey, setSavingKey] = useState<keyof AppSettings | null>(null);

  useEffect(() => {
    const load = async () => {
      try {
        const response = await fetch('/api/admin/settings');
        if (!response.ok) throw new Error('Failed to load settings');
        setSettings(await response.json());
      } catch {
        toast({
          title: 'Błąd',
          description: 'Nie udało się pobrać ustawień.',
          variant: 'destructive',
        });
      } finally {
        setIsLoading(false);
      }
    };
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleToggle = async (
    theme: (typeof SEASONAL_THEMES)[number],
    checked: boolean
  ) => {
    setSavingKey(theme.key);
    try {
      const response = await fetch('/api/admin/settings', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ [theme.key]: checked }),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || 'Failed to save');
      setSettings(data);
      toast({
        title: 'Zapisano',
        description: checked ? theme.enabledMessage : theme.disabledMessage,
      });
    } catch (error) {
      toast({
        title: 'Błąd',
        description: error instanceof Error ? error.message : 'Nie udało się zapisać ustawień.',
        variant: 'destructive',
      });
    } finally {
      setSavingKey(null);
    }
  };

  return (
    <div className="container mx-auto max-w-3xl p-4 md:p-8">
      <div className="mb-6 flex items-center gap-3">
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-primary/10 text-primary">
          <Settings className="h-5 w-5" />
        </span>
        <div>
          <h1 className="font-headline text-2xl font-extrabold tracking-tight md:text-3xl">Ustawienia</h1>
          <p className="text-sm text-muted-foreground">Globalne ustawienia aplikacji obowiązujące wszystkich użytkowników.</p>
        </div>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Motywy sezonowe</CardTitle>
          <CardDescription>Dekoracje i nakładki wizualne wyświetlane w aplikacji sportowca.</CardDescription>
        </CardHeader>
        <CardContent>
          {isLoading || !settings ? (
            <div className="space-y-4">
              <Skeleton className="h-14 w-full" />
              <Skeleton className="h-14 w-full" />
            </div>
          ) : (
            <div className="divide-y">
              {SEASONAL_THEMES.map((theme) => {
                const Icon = theme.icon;
                return (
                  <div key={theme.key} className="flex items-center gap-4 py-4 first:pt-0 last:pb-0">
                    <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-muted-foreground">
                      <Icon className="h-5 w-5" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <Label htmlFor={theme.id} className="block cursor-pointer text-sm font-semibold leading-snug">
                        {theme.title}
                      </Label>
                      <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                        {theme.description}
                      </p>
                    </div>
                    <Switch
                      id={theme.id}
                      checked={settings[theme.key]}
                      disabled={savingKey !== null}
                      onCheckedChange={(checked) => handleToggle(theme, checked)}
                    />
                  </div>
                );
              })}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
