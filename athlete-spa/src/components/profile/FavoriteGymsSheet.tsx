import { useMemo, useState } from 'react';
import { Check, MapPin } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { SearchField } from '@/components/ui/search-field';
import { useCollection, useUser, useUpdateDoc } from '@/lib/db-hooks';
import { useToast } from '@/hooks/use-toast';
import { cn } from '@/lib/utils';
import { localeTag, t } from '@/i18n';
import type { Gym, UserProfile } from '@/lib/types';
import { NoResults } from '@/components/ui/states';
import { EmptyState } from '@/components/ui/section';
import { choiceClass } from '@/components/ui/choice-card';

interface FavoriteGymsSheetProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  userProfile: UserProfile;
  onSaved: () => void;
}

/** Gym picker; the gyms list is only fetched while the sheet is mounted. */
export function FavoriteGymsSheet({ open, onOpenChange, userProfile, onSaved }: FavoriteGymsSheetProps) {
  const { user } = useUser();
  const { toast } = useToast();
  const { updateDoc } = useUpdateDoc();
  const { data: gyms, isLoading } = useCollection<Gym>('gyms');
  const [selected, setSelected] = useState<string[]>(() => userProfile.favoriteGymIds ?? []);
  const [search, setSearch] = useState('');
  const [isSaving, setIsSaving] = useState(false);

  const filtered = useMemo(() => {
    const term = search.trim().toLocaleLowerCase(localeTag());
    const list = gyms ?? [];
    if (!term) return list;
    return list.filter(g => [g.name, g.address].some(v => v?.toLocaleLowerCase(localeTag()).includes(term)));
  }, [gyms, search]);

  const initial = userProfile.favoriteGymIds ?? [];
  const isDirty = selected.length !== initial.length || selected.some(id => !initial.includes(id));

  const toggle = (id: string) =>
    setSelected(prev => (prev.includes(id) ? prev.filter(v => v !== id) : [...prev, id]));

  const handleSave = async () => {
    if (!user) return;
    setIsSaving(true);
    try {
      await updateDoc('users', user.uid, { ...userProfile, favoriteGymIds: selected });
      toast({ title: t('Zapisano ulubione siłownie') });
      onSaved();
      onOpenChange(false);
    } catch {
      toast({ title: t('Nie udało się zapisać siłowni'), variant: 'destructive' });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent
        side="bottom" className="flex flex-col"
      >
        <SheetHeader>
          <SheetTitle>{t('Ulubione siłownie')}</SheetTitle>
          <SheetDescription>{t('Wybierz miejsca, w których trenujesz najczęściej.')}</SheetDescription>
        </SheetHeader>

        <SearchField value={search} onChange={setSearch} placeholder={t('Szukaj siłowni')} />

        <div className="-mx-1 min-h-0 flex-1 overflow-y-auto px-1">
          {isLoading && !gyms ? (
            <div className="space-y-2">
              {Array.from({ length: 4 }).map((_, i) => (
                <Skeleton key={i} className="h-14 w-full rounded-2xl" />
              ))}
            </div>
          ) : filtered.length === 0 ? (
            search ? <NoResults query={search} onClear={() => setSearch('')} /> : <EmptyState title={t('Brak siłowni do wyboru')} />
          ) : (
            <ul className="space-y-2">
              {filtered.map(gym => {
                const isSelected = selected.includes(gym.id);
                return (
                  <li key={gym.id}>
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => toggle(gym.id)}
                      className={cn(
                        'press-card flex w-full items-center gap-3 p-3 text-left',
                        choiceClass(isSelected)
                      )}
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{gym.name}</p>
                        {gym.address && (
                          <p className="flex items-center gap-1 truncate text-xs text-muted-foreground">
                            <MapPin className="h-3 w-3 shrink-0" />
                            {gym.address}
                          </p>
                        )}
                      </div>
                      <span
                        className={cn(
                          'grid h-6 w-6 shrink-0 place-items-center rounded-full border transition-colors',
                          isSelected ? 'border-primary bg-primary text-primary-foreground' : 'border-border'
                        )}
                      >
                        {isSelected && <Check className="h-3.5 w-3.5" />}
                      </span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        <Button className="w-full" disabled={!isDirty} onClick={handleSave} loading={isSaving}>
          {selected.length > 0 ? t('Zapisz ({count})', { count: selected.length }) : t('Zapisz')}
        </Button>
      </SheetContent>
    </Sheet>
  );
}
