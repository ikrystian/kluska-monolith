import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Plus, Target, Trophy } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { EmptyState, SectionHeader } from '@/components/ui/section';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { useCollection, useUser } from '@/lib/db-hooks';
import { haptic } from '@/lib/haptics';
import { formatNumber, plural, t, tv } from '@/i18n';
import type { Achievement, Goal } from '@/lib/types';
import { useRewardsOverview, type GoalView } from '@/hooks/useRewards';
import { GoalCard } from '@/components/goals/GoalCard';
import { GoalFormSheet, GoalProgressSheet } from '@/components/goals/GoalFormSheet';
import { CompletedGoals } from '@/components/goals/CompletedGoals';
import { AddTrophySheet, TrophyGallery } from '@/components/goals/TrophyGallery';
import { ShareGoalDialog } from '@/components/goals/ShareGoalDialog';
import { RewardsHero } from '@/components/rewards/RewardsHero';
import { WeeklyQuests } from '@/components/rewards/WeeklyQuests';
import { AchievementTracks } from '@/components/rewards/AchievementTracks';
import { RewardCelebration, type Celebration } from '@/components/rewards/RewardCelebration';
import { TourAnchor } from '@/components/tour/TourAnchor';

const errorMessage = (cause: unknown, fallback: string) => (cause instanceof Error ? cause.message : fallback);

function AddButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="-my-2 flex min-h-11 shrink-0 items-center gap-1 text-sm font-semibold text-primary active:opacity-70"
    >
      <Plus className="h-4 w-4" /> {label}
    </button>
  );
}

export default function GoalsAndRewardsPage() {
  const { user } = useUser();
  const [searchParams, setSearchParams] = useSearchParams();
  const { overview, isLoading, error, refresh, createGoal, updateGoal, deleteGoal, completeGoal, markSeen } = useRewardsOverview(
    Boolean(user)
  );
  const { data: trophies, refetch: refetchTrophies } = useCollection<Achievement>(
    user ? 'achievements' : null,
    { ownerId: user?.uid },
    { sort: { date: -1 } }
  );

  const [formOpen, setFormOpen] = useState(false);
  const [editing, setEditing] = useState<GoalView | null>(null);
  const [progressGoal, setProgressGoal] = useState<GoalView | null>(null);
  const [goalToDelete, setGoalToDelete] = useState<GoalView | null>(null);
  const [goalToShare, setGoalToShare] = useState<GoalView | null>(null);
  const [trophyOpen, setTrophyOpen] = useState(false);
  const [trophyPrefill, setTrophyPrefill] = useState<{ title: string; description?: string } | null>(null);
  const [celebration, setCelebration] = useState<Celebration | null>(null);
  const [completingId, setCompletingId] = useState<string | null>(null);

  // Skrót „+” prowadzi tu z ?add=1 i od razu otwiera formularz.
  useEffect(() => {
    if (searchParams.get('add') !== '1') return;
    setEditing(null);
    setFormOpen(true);
    setSearchParams({}, { replace: true });
  }, [searchParams, setSearchParams]);

  // Osiągnięcia odblokowane poza tym ekranem (np. przez pomiar albo bieg) czekają tu na pokazanie.
  const unseen = overview?.unseen;
  useEffect(() => {
    if (!unseen || unseen.length === 0) return;
    setCelebration(current =>
      current ?? {
        title:
          unseen.length === 1
            ? t('Nowe osiągnięcie!')
            : `${plural(unseen.length, 'nowe osiągnięcie', 'nowe osiągnięcia', 'nowych osiągnięć')}!`,
        unlocked: unseen,
      }
    );
    void markSeen().catch(() => undefined);
  }, [unseen, markSeen]);

  const openCreate = () => {
    haptic('tap');
    setEditing(null);
    setFormOpen(true);
  };

  const handleComplete = async (goal: GoalView) => {
    setCompletingId(goal.id);
    try {
      const result = await completeGoal(goal.id);
      setCelebration({
        title: t('Cel osiągnięty!'),
        description:
          result.points > 0
            ? t('„{title}” — brawo! Razem +{xp} XP.', {
                title: goal.title,
                xp: result.points + result.newAchievements.reduce((sum, a) => sum + a.pointsAwarded, 0),
              })
            : t('„{title}” — brawo!', { title: goal.title }),
        points: result.points,
        levelUp: result.levelUp ? result.level : null,
        unlocked: result.newAchievements,
      });
      if (result.newAchievements.length > 0) void markSeen().catch(() => undefined);
    } catch (cause) {
      toast.error(errorMessage(cause, t('Nie udało się zamknąć celu.')));
    } finally {
      setCompletingId(null);
    }
  };

  const handleDelete = async () => {
    if (!goalToDelete) return;
    try {
      await deleteGoal(goalToDelete.id);
      haptic('impact');
      toast.success(t('Cel usunięty'));
    } catch (cause) {
      toast.error(errorMessage(cause, t('Nie udało się usunąć celu.')));
    } finally {
      setGoalToDelete(null);
    }
  };

  if (error && !overview) {
    return (
      <div className="page">
        <EmptyState
          icon={Target}
          title={t('Nie udało się wczytać celów')}
          description={t('Sprawdź połączenie i spróbuj ponownie.')}
          action={<Button onClick={() => void refresh()}>{t('Spróbuj ponownie')}</Button>}
        />
      </div>
    );
  }

  if (isLoading && !overview) {
    return (
      <div className="page space-y-5" aria-busy="true">
        <Skeleton className="h-64 w-full rounded-2xl" />
        <Skeleton className="h-32 w-full rounded-2xl" />
        <Skeleton className="h-48 w-full rounded-2xl" />
      </div>
    );
  }

  if (!overview) return null;

  const { active, completed } = overview.goals;

  return (
    <div className="page space-y-6">
      <TourAnchor name="goals-hero">
        <RewardsHero overview={overview} />
      </TourAnchor>

      <section data-tour="goals-list">
        <SectionHeader title={t('Twoje cele')} action={<AddButton label={t('Nowy cel')} onClick={openCreate} />} />
        {active.length === 0 ? (
          <EmptyState
            icon={Target}
            title={t('Nie masz jeszcze celu')}
            description={t('Ustaw cel, a postęp policzy się sam z Twoich treningów.')}
            action={<Button onClick={openCreate}>{t('Ustaw pierwszy cel')}</Button>}
          />
        ) : (
          <div className="space-y-2.5">
            {active.map(goal => (
              <GoalCard
                key={goal.id}
                goal={goal}
                busy={completingId === goal.id}
                onUpdateProgress={setProgressGoal}
                onComplete={handleComplete}
                onEdit={target => {
                  setEditing(target);
                  setFormOpen(true);
                }}
                onShare={setGoalToShare}
                onDelete={setGoalToDelete}
              />
            ))}
          </div>
        )}
      </section>

      {overview.quests.items.length > 0 && (
        <section>
          <SectionHeader title={t('Wyzwania tygodnia')} />
          <WeeklyQuests quests={overview.quests.items} />
        </section>
      )}

      <section data-tour="goals-tracks">
        <SectionHeader
          title={t('Osiągnięcia')}
          action={
            <span className="text-sm tabular-nums text-muted-foreground">
              {overview.profile.achievementCount} / {overview.profile.achievementTotal}
            </span>
          }
        />
        <AchievementTracks tracks={overview.tracks} />
      </section>

      {completed.length > 0 && (
        <section>
          <SectionHeader title={t('Osiągnięte cele')} />
          <CompletedGoals
            goals={completed}
            onMakeTrophy={goal => {
              setTrophyPrefill({
                title: goal.title,
                description: t('Cel osiągnięty: {target} {unit}.', { target: formatNumber(goal.target), unit: tv(goal.unit) }),
              });
              setTrophyOpen(true);
            }}
          />
        </section>
      )}

      <section data-tour="goals-trophies">
        <SectionHeader
          title={t('Trofea')}
          action={
            <AddButton
              label={t('Dodaj')}
              onClick={() => {
                haptic('tap');
                setTrophyPrefill(null);
                setTrophyOpen(true);
              }}
            />
          }
        />
        {trophies && trophies.length > 0 ? (
          <TrophyGallery achievements={trophies} />
        ) : (
          <EmptyState
            icon={Trophy}
            title={t('Galeria czeka na pierwsze trofeum')}
            description={t('Dodaj zdjęcie z zawodów, rekordu albo przemiany — własną pamiątkę.')}
          />
        )}
      </section>

      <GoalFormSheet
        open={formOpen}
        onOpenChange={setFormOpen}
        goal={editing}
        onCreate={async input => {
          await createGoal(input);
          toast.success(t('Cel ustawiony'));
        }}
        onUpdate={async (id, input) => {
          await updateGoal(id, input);
          toast.success(t('Cel zapisany'));
        }}
      />

      <GoalProgressSheet goal={progressGoal} onClose={() => setProgressGoal(null)} onSave={(goal, current) => updateGoal(goal.id, { current })} />

      {user && (
        <AddTrophySheet
          open={trophyOpen}
          onOpenChange={setTrophyOpen}
          ownerId={user.uid}
          prefill={trophyPrefill}
          onSaved={() => {
            toast.success(t('Trofeum dodane'));
            refetchTrophies();
          }}
        />
      )}

      {/* Obrazek do udostępnienia potrzebuje terminu jako tekstu; brak terminu po prostu go pomija. */}
      <ShareGoalDialog
        goal={goalToShare ? ({ ...goalToShare, deadline: goalToShare.deadline ?? '' } as Goal) : null}
        onClose={() => setGoalToShare(null)}
      />

      <AlertDialog open={goalToDelete !== null} onOpenChange={open => !open && setGoalToDelete(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>{t('Usunąć ten cel?')}</AlertDialogTitle>
            <AlertDialogDescription>
              {t('„{title}” zniknie razem z historią postępu. Tego nie da się cofnąć.', { title: goalToDelete?.title ?? '' })}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>{t('Anuluj')}</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleDelete()}>{t('Usuń cel')}</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <RewardCelebration celebration={celebration} onClose={() => setCelebration(null)} />
    </div>
  );
}
