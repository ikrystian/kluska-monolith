'use client';

import { useEffect, useState } from 'react';
import { Loader2, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Tabs, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { LocalUploadButton } from '@/components/shared/LocalUploadButton';
import { useToast } from '@/hooks/use-toast';
import {
  UPDATE_AUDIENCES,
  UPDATE_AUDIENCE_LABEL,
  UPDATE_LIMITS,
  UPDATE_LINK_PRESETS,
  type ProductUpdateData,
  type UpdateAudience,
  type UpdateLanguage,
} from '@/lib/product-updates';
import { resolveStoredImageUrl } from '@/lib/upload';

interface TextsForm {
  title: string;
  summary: string;
  body: string;
  ctaLabel: string;
}

interface FormState {
  texts: Record<UpdateLanguage, TextsForm>;
  imageUrl: string;
  /** `none`, one of the preset paths, or `custom` (then `customLink` holds the address). */
  linkChoice: string;
  customLink: string;
  requiresAppVersion: string;
  audience: UpdateAudience;
}

const NO_LINK = 'none';
const CUSTOM_LINK = 'custom';

const LANGUAGE_LABEL: Record<UpdateLanguage, string> = { pl: 'Polski', en: 'English', de: 'Deutsch' };

const emptyTexts = (): TextsForm => ({ title: '', summary: '', body: '', ctaLabel: '' });

function initialState(update: ProductUpdateData | null): FormState {
  const link = update?.link ?? '';
  const isPreset = UPDATE_LINK_PRESETS.some((preset) => preset.href === link);
  const from = (texts?: { title?: string; summary?: string; body?: string; ctaLabel?: string }): TextsForm => ({
    title: texts?.title ?? '',
    summary: texts?.summary ?? '',
    body: texts?.body ?? '',
    ctaLabel: texts?.ctaLabel ?? '',
  });

  return {
    texts: {
      pl: from(update ?? undefined),
      en: from(update?.translations?.en),
      de: from(update?.translations?.de),
    },
    imageUrl: update?.imageUrl ?? '',
    linkChoice: !link ? NO_LINK : isPreset ? link : CUSTOM_LINK,
    customLink: link && !isPreset ? link : '',
    requiresAppVersion: update?.requiresAppVersion ?? '',
    audience: update?.audience ?? 'all',
  };
}

interface ProductUpdateDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Update being edited; `null` adds a new one. */
  update: ProductUpdateData | null;
  onSaved: (update: ProductUpdateData) => void;
}

export function ProductUpdateDialog({ open, onOpenChange, update, onSaved }: ProductUpdateDialogProps) {
  const { toast } = useToast();
  const [form, setForm] = useState<FormState>(() => initialState(update));
  const [language, setLanguage] = useState<UpdateLanguage>('pl');
  const [isSaving, setIsSaving] = useState(false);

  // Each opening starts from the update being edited (or a blank one).
  useEffect(() => {
    if (open) {
      setForm(initialState(update));
      setLanguage('pl');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, update]);

  const isPublished = update?.status === 'published';
  const current = form.texts[language];
  const polish = form.texts.pl;

  const set = <K extends keyof FormState>(key: K, value: FormState[K]) => setForm((state) => ({ ...state, [key]: value }));
  const setText = (field: keyof TextsForm, value: string) =>
    setForm((state) => ({ ...state, texts: { ...state.texts, [language]: { ...state.texts[language], [field]: value } } }));

  const handleSave = async () => {
    const link = form.linkChoice === NO_LINK ? '' : form.linkChoice === CUSTOM_LINK ? form.customLink.trim() : form.linkChoice;

    const payload = {
      ...form.texts.pl,
      imageUrl: form.imageUrl,
      link,
      requiresAppVersion: form.requiresAppVersion,
      audience: form.audience,
      translations: { en: form.texts.en, de: form.texts.de },
    };

    setIsSaving(true);
    try {
      const response = await fetch(update ? `/api/admin/product-updates/${update.id}` : '/api/admin/product-updates', {
        method: update ? 'PATCH' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = await response.json().catch(() => null);
      if (!response.ok) throw new Error(data?.error || 'Nie udało się zapisać nowości.');

      toast({
        title: 'Zapisano',
        description: update ? 'Nowość została zaktualizowana.' : 'Nowość zapisana jako szkic. Opublikuj ją z listy.',
      });
      onOpenChange(false);
      onSaved(data.update as ProductUpdateData);
    } catch (error) {
      toast({
        title: 'Błąd',
        description: error instanceof Error ? error.message : 'Nie udało się zapisać nowości.',
        variant: 'destructive',
      });
    } finally {
      setIsSaving(false);
    }
  };

  const previewTitle = current.title || polish.title;
  const previewSummary = current.summary || polish.summary;
  const previewBody = current.body || polish.body;
  const previewCta = current.ctaLabel || polish.ctaLabel;

  return (
    <Dialog open={open} onOpenChange={(next) => !isSaving && onOpenChange(next)}>
      <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader>
          <DialogTitle>{update ? 'Edytuj nowość' : 'Nowa nowość'}</DialogTitle>
          <DialogDescription>
            Użytkownik zobaczy ją w oknie „Co nowego” i na liście Nowości w menu aplikacji. Wpis w dzwonku i e-mail wybierzesz przy publikacji.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5">
          <Tabs value={language} onValueChange={(value) => setLanguage(value as UpdateLanguage)}>
            <TabsList>
              {(['pl', 'en', 'de'] as const).map((code) => (
                <TabsTrigger key={code} value={code}>
                  {LANGUAGE_LABEL[code]}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
          {language !== 'pl' && (
            <p className="-mt-2 text-xs text-muted-foreground">
              Puste pola pokażą się w wersji polskiej. Tłumaczenie czyta osoba z aplikacją w tym języku.
            </p>
          )}

          <div className="space-y-2">
            <Label htmlFor="update-title">Tytuł{language === 'pl' ? '' : ' (opcjonalnie)'}</Label>
            <Input
              id="update-title"
              value={current.title}
              maxLength={UPDATE_LIMITS.title}
              placeholder={language === 'pl' ? 'np. Lista zakupów z przepisów' : polish.title}
              onChange={(event) => setText('title', event.target.value)}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="update-summary">Krótki opis{language === 'pl' ? '' : ' (opcjonalnie)'}</Label>
            <Textarea
              id="update-summary"
              rows={2}
              value={current.summary}
              maxLength={UPDATE_LIMITS.summary}
              placeholder={language === 'pl' ? undefined : polish.summary}
              onChange={(event) => setText('summary', event.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              {current.summary.length}/{UPDATE_LIMITS.summary} znaków. Trafia też do wpisu w dzwonku i do zajawki e-maila.
            </p>
          </div>

          <div className="space-y-2">
            <Label htmlFor="update-body">Treść (opcjonalnie)</Label>
            <Textarea
              id="update-body"
              rows={6}
              value={current.body}
              maxLength={UPDATE_LIMITS.body}
              placeholder={language === 'pl' ? undefined : polish.body}
              onChange={(event) => setText('body', event.target.value)}
            />
            <p className="text-xs text-muted-foreground">
              Zwykły tekst. Akapity oddziel pustą linią, a punktory zaczynaj od „- ”. Wymagany jest opis albo treść.
            </p>
          </div>

          <div className="space-y-2">
            <Label>Zdjęcie (opcjonalnie)</Label>
            {form.imageUrl ? (
              <div className="space-y-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={resolveStoredImageUrl(form.imageUrl)}
                  alt="Podgląd zdjęcia nowości"
                  className="aspect-[2/1] w-full rounded-lg border object-cover"
                />
                <Button type="button" variant="outline" size="sm" onClick={() => set('imageUrl', '')}>
                  <Trash2 className="mr-2 h-3.5 w-3.5" />
                  Usuń zdjęcie
                </Button>
              </div>
            ) : (
              <LocalUploadButton
                dropzone
                label="Wybierz zdjęcie"
                onComplete={(files) => files[0] && set('imageUrl', files[0].url)}
                onError={(error) => toast({ title: 'Błąd', description: error.message, variant: 'destructive' })}
              />
            )}
            <p className="text-xs text-muted-foreground">Poziome, ok. 1200×600 px. Pokazuje się w oknie, na liście i w e-mailu.</p>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="update-link">Dokąd prowadzi przycisk</Label>
              <Select value={form.linkChoice} onValueChange={(value) => set('linkChoice', value)}>
                <SelectTrigger id="update-link">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value={NO_LINK}>Donikąd (sama informacja)</SelectItem>
                  {UPDATE_LINK_PRESETS.map((preset) => (
                    <SelectItem key={preset.href} value={preset.href}>
                      {preset.label}
                    </SelectItem>
                  ))}
                  <SelectItem value={CUSTOM_LINK}>Własny adres…</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-2">
              <Label htmlFor="update-cta">Tekst przycisku{language === 'pl' ? '' : ' (opcjonalnie)'}</Label>
              <Input
                id="update-cta"
                value={current.ctaLabel}
                maxLength={UPDATE_LIMITS.ctaLabel}
                placeholder={language === 'pl' ? 'np. Wypróbuj' : polish.ctaLabel}
                onChange={(event) => setText('ctaLabel', event.target.value)}
              />
            </div>
          </div>
          {form.linkChoice === CUSTOM_LINK && (
            <div className="-mt-2 space-y-2">
              <Input
                aria-label="Własny adres"
                value={form.customLink}
                maxLength={UPDATE_LIMITS.link}
                placeholder="https://… albo /athlete/…"
                onChange={(event) => set('customLink', event.target.value)}
              />
              <p className="text-xs text-muted-foreground">Adres https:// otwiera się w przeglądarce, ścieżka /athlete/… wewnątrz aplikacji.</p>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <Label htmlFor="update-audience">Odbiorcy</Label>
              <Select value={form.audience} disabled={isPublished} onValueChange={(value) => set('audience', value as UpdateAudience)}>
                <SelectTrigger id="update-audience">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {UPDATE_AUDIENCES.map((audience) => (
                    <SelectItem key={audience} value={audience}>
                      {UPDATE_AUDIENCE_LABEL[audience]}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {isPublished && <p className="text-xs text-muted-foreground">Po publikacji nie można zmienić odbiorców.</p>}
            </div>
            <div className="space-y-2">
              <Label htmlFor="update-version">Wymagana wersja aplikacji (opcjonalnie)</Label>
              <Input
                id="update-version"
                value={form.requiresAppVersion}
                maxLength={20}
                placeholder="np. 0.9.6"
                onChange={(event) => set('requiresAppVersion', event.target.value)}
              />
              <p className="text-xs text-muted-foreground">Starsza wersja zobaczy „dostępne po aktualizacji” zamiast przycisku.</p>
            </div>
          </div>

          <div className="space-y-2 rounded-xl border bg-muted/30 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">Podgląd ({LANGUAGE_LABEL[language]})</p>
            {form.imageUrl && (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={resolveStoredImageUrl(form.imageUrl)} alt="" className="aspect-[2/1] w-full rounded-lg object-cover" />
            )}
            <p className="text-lg font-bold leading-tight">{previewTitle || 'Tytuł nowości'}</p>
            {previewSummary && <p className="text-sm text-muted-foreground">{previewSummary}</p>}
            {previewBody && <p className="whitespace-pre-line text-sm">{previewBody}</p>}
            {form.linkChoice !== NO_LINK && (
              <span className="inline-flex h-9 items-center rounded-full bg-primary px-4 text-sm font-semibold text-primary-foreground">
                {previewCta || 'Zobacz'}
              </span>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button type="button" variant="secondary" disabled={isSaving} onClick={() => onOpenChange(false)}>
            Anuluj
          </Button>
          <Button type="button" disabled={isSaving} onClick={handleSave}>
            {isSaving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {update ? 'Zapisz zmiany' : 'Zapisz szkic'}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
