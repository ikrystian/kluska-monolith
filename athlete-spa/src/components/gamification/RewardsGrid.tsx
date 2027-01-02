import { useState } from 'react';
import { Coins, Gift } from '@/components/icons';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { EmptyState } from '@/components/ui/section';
import { Skeleton } from '@/components/ui/skeleton';
import type { Reward } from '@/hooks/useGamification';
import { useToast } from '@/hooks/use-toast';
import { formatNumber, t } from '@/i18n';

interface RewardsGridProps {
  rewards: Reward[];
  currentBalance: number;
  onRedeem: (rewardId: string) => Promise<unknown>;
  isLoading?: boolean;
}

const TIERS: Record<string, { label: string; className: string }> = {
  bronze: { label: t('Brąz'), className: 'bg-bronze text-black' },
  silver: { label: t('Srebro'), className: 'bg-silver text-black' },
  gold: { label: t('Złoto'), className: 'bg-gold text-black' },
  platinum: { label: t('Platyna'), className: 'bg-social text-black' },
};

const CATEGORY_LABELS: Record<string, string> = {
  digital: t('Cyfrowa'),
  physical: t('Fizyczna'),
  experience: t('Doświadczenie'),
};

function Price({ value }: { value: number }) {
  return (
    <span className="num flex items-center gap-1 text-lg">
      <Coins className="h-4 w-4 text-gold" aria-hidden />
      {formatNumber(value)}
    </span>
  );
}

export function RewardsGrid({ rewards, currentBalance, onRedeem, isLoading }: RewardsGridProps) {
  const { toast } = useToast();
  const [selected, setSelected] = useState<Reward | null>(null);
  const [busy, setBusy] = useState(false);

  const redeem = async () => {
    if (!selected) return;
    setBusy(true);
    try {
      await onRedeem(selected.id);
      toast({ title: t('Odebrano nagrodę: {title}', { title: selected.title }), variant: 'success' });
      setSelected(null);
    } catch (error) {
      console.error('Reward not redeemed:', error);
      toast({ title: t('Nie udało się odebrać nagrody'), variant: 'destructive' });
    } finally {
      setBusy(false);
    }
  };

  if (isLoading) {
    return (
      <div className="space-y-3">
        {Array.from({ length: 4 }, (_, i) => (
          <Skeleton key={i} className="h-32 w-full rounded-2xl" />
        ))}
      </div>
    );
  }

  if (rewards.length === 0) {
    return <EmptyState icon={Gift} title={t('Brak dostępnych nagród')} description={t('Gdy pojawi się coś do odebrania, zobaczysz to tutaj.')} />;
  }

  return (
    <>
      <ul className="space-y-3">
        {rewards.map(reward => {
          const affordable = currentBalance >= reward.fitCoinCost;
          const tier = TIERS[reward.tier];
          return (
            <li key={reward.id} className="rounded-2xl bg-card p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[15px] font-bold leading-snug">{reward.title}</p>
                  <p className="text-xs text-muted-foreground">{CATEGORY_LABELS[reward.category] ?? reward.category}</p>
                </div>
                <Badge className={tier?.className}>{tier?.label ?? reward.tier}</Badge>
              </div>
              <p className="mt-2 line-clamp-2 text-sm text-muted-foreground">{reward.description}</p>
              <div className="mt-3 flex items-center justify-between gap-3">
                <Price value={reward.fitCoinCost} />
                <Button size="sm" disabled={!affordable} onClick={() => setSelected(reward)}>
                  {affordable ? t('Odbierz') : t('Za mało FitCoinów')}
                </Button>
              </div>
            </li>
          );
        })}
      </ul>

      <ConfirmDialog
        open={Boolean(selected)}
        onOpenChange={open => !open && setSelected(null)}
        title={t('Odebrać nagrodę?')}
        description={selected?.title}
        confirmLabel={t('Odbierz')}
        destructive={false}
        busy={busy}
        keepOpen
        onConfirm={() => void redeem()}
      >
        {selected && (
          <dl className="divide-y divide-border border-y border-border text-sm">
            <div className="flex items-center justify-between py-2.5">
              <dt>{t('Koszt')}</dt>
              <dd><Price value={selected.fitCoinCost} /></dd>
            </div>
            <div className="flex items-center justify-between py-2.5">
              <dt>{t('Saldo po odebraniu')}</dt>
              <dd><Price value={currentBalance - selected.fitCoinCost} /></dd>
            </div>
          </dl>
        )}
      </ConfirmDialog>
    </>
  );
}
