import { useEffect, useState } from 'react';
import { BookmarkPlus, Loader2 } from 'lucide-react';
import toast from 'react-hot-toast';

import { apiFetch } from '@/lib/api-client';
import { haptic } from '@/lib/haptics';
import { formatKcal, sumTotals, type DiaryEntry, type MealType } from '@/lib/nutrition';
import { MacroSummary } from '@/components/nutrition/FoodParts';
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import { t } from '@/i18n';

export interface MealDraft {
    mealType: MealType;
    entries: DiaryEntry[];
}

interface SaveMealSheetProps {
    /** The diary meal being saved; `null` keeps the sheet closed. */
    draft: MealDraft | null;
    onClose: () => void;
}

/** Turns the entries of one diary meal into a named meal that can be logged again in one tap. */
export function SaveMealSheet({ draft, onClose }: SaveMealSheetProps) {
    // The last draft stays rendered while the sheet slides away.
    const [shown, setShown] = useState<MealDraft | null>(draft);
    const [openings, setOpenings] = useState(0);
    useEffect(() => {
        if (!draft) return;
        setShown(draft);
        setOpenings((count) => count + 1);
    }, [draft]);

    return (
        <Sheet open={draft !== null} onOpenChange={(open) => !open && onClose()}>
            <SheetContent side="bottom" onOpenAutoFocus={(event) => event.preventDefault()}>
                {shown && <MealForm key={openings} draft={shown} onClose={onClose} />}
            </SheetContent>
        </Sheet>
    );
}

function MealForm({ draft, onClose }: { draft: MealDraft; onClose: () => void }) {
    const [name, setName] = useState('');
    const [excluded, setExcluded] = useState<ReadonlySet<string>>(new Set());
    const [isSaving, setIsSaving] = useState(false);

    const chosen = draft.entries.filter((entry) => !excluded.has(entry.id));
    const totals = sumTotals(chosen);
    const trimmedName = name.trim();
    const valid = trimmedName !== '' && chosen.length > 0;

    const toggle = (id: string) =>
        setExcluded((current) => {
            const next = new Set(current);
            if (!next.delete(id)) next.add(id);
            return next;
        });

    const handleSubmit = async (event: React.FormEvent) => {
        event.preventDefault();
        if (!valid || isSaving) return;
        setIsSaving(true);
        try {
            const response = await apiFetch('/api/athlete/nutrition/meals', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ name: trimmedName, mealType: draft.mealType, entryIds: chosen.map((entry) => entry.id) }),
            });
            if (response.status === 409) {
                toast.error(t('Masz już 100 zapisanych posiłków. Usuń któryś, aby dodać nowy.'));
                return;
            }
            if (!response.ok) throw new Error('Request failed');
            haptic('success');
            toast.success(t('Zapisano „{name}". Znajdziesz go w „Moje posiłki".', { name: trimmedName }));
            onClose();
        } catch {
            toast.error(t('Nie udało się zapisać posiłku. Spróbuj ponownie.'));
        } finally {
            setIsSaving(false);
        }
    };

    return (
        <form onSubmit={handleSubmit} className="space-y-4">
            <SheetHeader>
                <SheetTitle className="text-lg">{t('Zapisz jako posiłek')}</SheetTitle>
                <SheetDescription>{t('Następnym razem dodasz wszystko jednym tapnięciem.')}</SheetDescription>
            </SheetHeader>

            <Input
                value={name}
                onChange={(event) => setName(event.target.value)}
                maxLength={120}
                placeholder={t('Nazwa posiłku, np. owsianka z bananem')}
                aria-label={t('Nazwa')}
                autoComplete="off"
                enterKeyHint="done"
                className="h-12 rounded-2xl border-transparent bg-secondary/60 text-[15px]"
            />

            <ul className="max-h-[32dvh] divide-y divide-border/50 overflow-y-auto overscroll-contain rounded-2xl bg-secondary/40">
                {draft.entries.map((entry) => (
                    <li key={entry.id}>
                        <label className="flex cursor-pointer items-center gap-3 px-3.5 py-3">
                            <Checkbox checked={!excluded.has(entry.id)} onCheckedChange={() => toggle(entry.id)} />
                            <span className="min-w-0 flex-1 truncate text-sm font-medium">{entry.name}</span>
                            <span className="shrink-0 text-xs tabular-nums text-muted-foreground">{formatKcal(entry.calories)} kcal</span>
                        </label>
                    </li>
                ))}
            </ul>

            <MacroSummary {...totals} calories={Math.round(totals.calories)} />

            <Button type="submit" className="h-12 w-full rounded-2xl text-[15px]" disabled={!valid || isSaving}>
                {isSaving ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <BookmarkPlus className="mr-2 h-4 w-4" />}
                {t('Zapisz posiłek')}
            </Button>
        </form>
    );
}
