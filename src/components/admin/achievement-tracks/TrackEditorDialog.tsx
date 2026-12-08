'use client';

import { useEffect, useMemo, useState } from 'react';
import { Loader2, Plus, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import {
  RARITY_LABEL,
  RARITY_XP,
  type AdminTrack,
  type BadgeOption,
  type Rarity,
  type TracksResponse,
} from './types';

const NO_BADGE = '__none__';
const UNIT_LABEL: Record<string, string> = { '': '(brak)', t: 't', kg: 'kg', km: 'km', dni: 'dni', 'tyg.': 'tyg.', h: 'h' };

interface TierDraft {
  /** Klucz istniejącego poziomu — brak dla nowo dodanego. */
  key?: string;
  threshold: string;
  name: string;
  rarity: Rarity;
  xp: string;
  badgeId: string | null;
}

interface TrackDraft {
  trackId: string;
  title: string;
  blurb: string;
  metric: string;
  unit: string;
  scale: string;
  icon: string;
  order: string;
  isActive: boolean;
  tiers: TierDraft[];
}

export interface TrackPayload {
  trackId?: string;
  title: string;
  blurb: string;
  metric: string;
  unit: string;
  scale: number;
  icon: string;
  order: number;
  isActive: boolean;
  tiers: { key?: string; threshold: number; name: string; rarity: Rarity; xp: number | null; badgeId: string | null }[];
}

const toDraft = (track: AdminTrack | null, nextOrder: number): TrackDraft =>
  track
    ? {
        trackId: track.trackId,
        title: track.title,
        blurb: track.blurb,
        metric: track.metric,
        unit: track.unit,
        scale: String(track.scale),
        icon: track.icon,
        order: String(track.order),
        isActive: track.isActive,
        tiers: track.tiers.map(tier => ({
          key: tier.key,
          threshold: String(tier.threshold),
          name: tier.name,
          rarity: tier.rarity,
          xp: tier.xp === null ? '' : String(tier.xp),
          badgeId: tier.badgeId,
        })),
      }
    : {
        trackId: '',
        title: '',
        blurb: '',
        metric: 'workoutCount',
        unit: '',
        scale: '1',
        icon: 'trophy',
        order: String(nextOrder),
        isActive: true,
        tiers: [{ threshold: '1', name: '', rarity: 'common', xp: '', badgeId: null }],
      };

const parseNumber = (value: string) => Number(value.replace(',', '.'));

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  track: AdminTrack | null;
  dictionaries: Pick<TracksResponse, 'metrics' | 'icons' | 'units'>;
  badges: BadgeOption[];
  nextOrder: number;
  onSave: (payload: TrackPayload) => Promise<void>;
}

export function TrackEditorDialog({ open, onOpenChange, track, dictionaries, badges, nextOrder, onSave }: Props) {
  const [draft, setDraft] = useState<TrackDraft>(() => toDraft(track, nextOrder));
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    setDraft(toDraft(track, nextOrder));
    setError(null);
  }, [open, track, nextOrder]);

  // Odznaki tej ścieżki przy otwarciu — można je przesuwać między jej poziomami.
  const ownBadgeIds = useMemo(() => new Set(track?.tiers.flatMap(tier => (tier.badgeId ? [tier.badgeId] : [])) ?? []), [track]);

  const set = <K extends keyof TrackDraft>(field: K, value: TrackDraft[K]) => setDraft(current => ({ ...current, [field]: value }));
  const setTier = (index: number, patch: Partial<TierDraft>) =>
    setDraft(current => ({ ...current, tiers: current.tiers.map((tier, i) => (i === index ? { ...tier, ...patch } : tier)) }));

  const addTier = () =>
    setDraft(current => {
      const last = current.tiers.at(-1);
      const threshold = last ? String(parseNumber(last.threshold) * 2 || 1) : '1';
      return { ...current, tiers: [...current.tiers, { threshold, name: '', rarity: last?.rarity ?? 'common', xp: '', badgeId: null }] };
    });

  const handleSave = async () => {
    setError(null);
    const tiers = draft.tiers.map(tier => ({
      key: tier.key,
      threshold: parseNumber(tier.threshold),
      name: tier.name.trim(),
      rarity: tier.rarity,
      xp: tier.xp.trim() === '' ? null : parseNumber(tier.xp),
      badgeId: tier.badgeId,
    }));
    if (!track && !/^[a-z0-9_]+$/.test(draft.trackId)) {
      setError('Identyfikator: tylko małe litery, cyfry i podkreślnik (np. "pull_ups").');
      return;
    }
    if (tiers.some(tier => !Number.isFinite(tier.threshold) || tier.threshold <= 0)) {
      setError('Każdy próg musi być liczbą większą od zera.');
      return;
    }
    if (tiers.some(tier => tier.xp !== null && (!Number.isFinite(tier.xp) || tier.xp < 0))) {
      setError('XP musi być liczbą nieujemną (puste = domyślne dla rzadkości).');
      return;
    }

    setSaving(true);
    try {
      await onSave({
        ...(track ? {} : { trackId: draft.trackId }),
        title: draft.title.trim(),
        blurb: draft.blurb.trim(),
        metric: draft.metric,
        unit: draft.unit,
        scale: parseNumber(draft.scale),
        icon: draft.icon,
        order: Math.round(parseNumber(draft.order) || 0),
        isActive: draft.isActive,
        tiers,
      });
      onOpenChange(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Nie udało się zapisać ścieżki.');
    } finally {
      setSaving(false);
    }
  };

  const usedInForm = (index: number) => new Set(draft.tiers.flatMap((tier, i) => (i !== index && tier.badgeId ? [tier.badgeId] : [])));

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-5xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle>{track ? `Edycja ścieżki: ${track.title}` : 'Nowa ścieżka osiągnięć'}</DialogTitle>
          <DialogDescription>
            Progi podajesz w jednostce wyświetlanej (np. tony). Zmiana progu nie odbiera użytkownikom już zdobytych poziomów.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-1.5">
            <Label htmlFor="track-id">Identyfikator</Label>
            <Input
              id="track-id"
              value={draft.trackId}
              disabled={Boolean(track)}
              placeholder="np. pull_ups"
              onChange={event => set('trackId', event.target.value.trim().toLowerCase())}
            />
          </div>
          <div className="space-y-1.5">
            <Label htmlFor="track-title">Nazwa</Label>
            <Input id="track-title" value={draft.title} onChange={event => set('title', event.target.value)} />
          </div>
          <div className="space-y-1.5 md:col-span-2">
            <Label htmlFor="track-blurb">Opis (za co nagradza)</Label>
            <Textarea id="track-blurb" rows={2} value={draft.blurb} onChange={event => set('blurb', event.target.value)} />
          </div>
          <div className="space-y-1.5">
            <Label>Statystyka</Label>
            <Select value={draft.metric} onValueChange={value => set('metric', value)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {dictionaries.metrics.map(metric => (
                  <SelectItem key={metric.value} value={metric.value}>
                    {metric.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <Label>Jednostka</Label>
              <Select value={draft.unit || '__empty__'} onValueChange={value => set('unit', value === '__empty__' ? '' : value)}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {dictionaries.units.map(unit => (
                    <SelectItem key={unit || '__empty__'} value={unit || '__empty__'}>
                      {UNIT_LABEL[unit] ?? unit}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="track-scale">Dzielnik</Label>
              <Input id="track-scale" inputMode="decimal" value={draft.scale} onChange={event => set('scale', event.target.value)} />
            </div>
            <p className="col-span-2 text-xs text-muted-foreground">
              Wartość statystyki dzielona przez dzielnik daje jednostkę (np. kg → t: 1000, minuty → h: 60).
            </p>
          </div>
          <div className="space-y-1.5">
            <Label>Ikona</Label>
            <Select value={draft.icon} onValueChange={value => set('icon', value)}>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {dictionaries.icons.map(icon => (
                  <SelectItem key={icon} value={icon}>
                    {icon}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid grid-cols-2 items-end gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="track-order">Kolejność</Label>
              <Input id="track-order" inputMode="numeric" value={draft.order} onChange={event => set('order', event.target.value)} />
            </div>
            <label className="flex h-10 items-center gap-2 text-sm">
              <Switch checked={draft.isActive} onCheckedChange={value => set('isActive', value)} />
              Aktywna
            </label>
          </div>
        </div>

        <div className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold">Poziomy</h3>
            <Button type="button" variant="outline" size="sm" onClick={addTier}>
              <Plus className="mr-1 h-4 w-4" /> Dodaj poziom
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Poziomy są zapisywane w kolejności rosnących progów. Puste XP = domyślne dla rzadkości. Odznaka jest przyznawana
            razem z poziomem (bez jej własnych punktów).
          </p>

          <div className="space-y-2">
            {draft.tiers.map((tier, index) => {
              const taken = usedInForm(index);
              return (
                <div key={tier.key ?? `new-${index}`} className="grid grid-cols-12 items-end gap-2 rounded-md border p-2">
                  <div className="col-span-6 space-y-1 md:col-span-2">
                    <Label className="text-xs">Próg {draft.unit && `(${draft.unit})`}</Label>
                    <Input inputMode="decimal" value={tier.threshold} onChange={event => setTier(index, { threshold: event.target.value })} />
                  </div>
                  <div className="col-span-6 space-y-1 md:col-span-3">
                    <Label className="text-xs">Nazwa</Label>
                    <Input value={tier.name} onChange={event => setTier(index, { name: event.target.value })} />
                  </div>
                  <div className="col-span-4 space-y-1 md:col-span-2">
                    <Label className="text-xs">Rzadkość</Label>
                    <Select value={tier.rarity} onValueChange={value => setTier(index, { rarity: value as Rarity })}>
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        {(Object.keys(RARITY_LABEL) as Rarity[]).map(rarity => (
                          <SelectItem key={rarity} value={rarity}>
                            {RARITY_LABEL[rarity]}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="col-span-3 space-y-1 md:col-span-1">
                    <Label className="text-xs">XP</Label>
                    <Input
                      inputMode="numeric"
                      placeholder={String(RARITY_XP[tier.rarity])}
                      value={tier.xp}
                      onChange={event => setTier(index, { xp: event.target.value })}
                    />
                  </div>
                  <div className="col-span-5 space-y-1 md:col-span-3">
                    <Label className="text-xs">Odznaka</Label>
                    <Select
                      value={tier.badgeId ?? NO_BADGE}
                      onValueChange={value => setTier(index, { badgeId: value === NO_BADGE ? null : value })}
                    >
                      <SelectTrigger>
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value={NO_BADGE}>Brak</SelectItem>
                        {badges.map(badge => {
                          const elsewhere = Boolean(badge.linkedTo) && !ownBadgeIds.has(badge._id);
                          const disabled = taken.has(badge._id) || elsewhere;
                          return (
                            <SelectItem key={badge._id} value={badge._id} disabled={disabled}>
                              <span className="flex items-center gap-2">
                                {badge.iconUrl ? (
                                  // eslint-disable-next-line @next/next/no-img-element
                                  <img src={badge.iconUrl} alt="" className="h-5 w-5 rounded object-cover" />
                                ) : null}
                                {badge.name}
                                {!badge.isActive && ' (nieaktywna)'}
                                {elsewhere && ` (przypięta: ${badge.linkedTo})`}
                              </span>
                            </SelectItem>
                          );
                        })}
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="col-span-12 flex justify-end gap-1 md:col-span-1">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      className="h-8 w-8 text-destructive hover:text-destructive"
                      disabled={draft.tiers.length === 1}
                      onClick={() => setDraft(current => ({ ...current, tiers: current.tiers.filter((_, i) => i !== index) }))}
                      aria-label="Usuń poziom"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {error && <p className="text-sm text-destructive">{error}</p>}

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
            Anuluj
          </Button>
          <Button onClick={() => void handleSave()} disabled={saving || !draft.title.trim()}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Zapisz
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
