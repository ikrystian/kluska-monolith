import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { toast } from '@/hooks/use-toast';
import { AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import { Progress } from '@/components/ui/progress';
import { RowChevron } from '@/components/ui/pill';
import { Skeleton } from '@/components/ui/skeleton';
import { LoadError } from '@/components/ui/states';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ChestReveal } from '@/components/pet/ChestReveal';
import { PetActionBar } from '@/components/pet/PetActionBar';
import { PetAdoption } from '@/components/pet/PetAdoption';
import { TOY_ACTION, type PetAction } from '@/components/pet/PetAvatar';
import { PetNeeds } from '@/components/pet/PetNeeds';
import { PetProfileSheet } from '@/components/pet/PetProfileSheet';
import { PetShelf } from '@/components/pet/PetShelf';
import { PetStage, StageBubble, StageFrame, type StageGain } from '@/components/pet/PetStage';
import { CATEGORY_META, itemEffect, MOOD_LABEL, petLine, STAGE_LABEL } from '@/components/pet/pet-meta';
import { canEat, itemStatus, lookWith, suggestFood, suggestToy } from '@/components/pet/pet-shelf';
import { usePet } from '@/hooks/usePet';
import { haptic } from '@/lib/haptics';
import type { ChestLoot, PetItem, PetItemCategory } from '@/models/types/pet';
import { formatNumber, t, tv } from '@/i18n';

const SHELVES: PetItemCategory[] = ['food', 'toy', 'clothes', 'decor'];

const EAT_MS = 1900;
const PLAY_MS = 3400;
/** Serwer liczy głaskanie rzadziej; częstsze żądania nic by nie dały. */
const STROKE_EVERY_MS = 4000;

/** Co pupil mówi w trakcie akcji. */
function actionLine(action: PetAction): string | null {
  if (action === 'idle' || action === 'cheer') return null;
  if (action === 'eat') return t('Mniam!');
  if (action === 'pet') return t('Jeszcze za uszkiem…');
  return t('Ale zabawa!');
}

export default function PetPage() {
  const { state, pet, isLoading, error, refresh, adopt, buy, feed, play, stroke, equip, setRoom, openChest, rename, switchPet } = usePet();
  const navigate = useNavigate();
  const [shelf, setShelf] = useState<PetItemCategory>('food');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const [action, setAction] = useState<PetAction>('idle');
  const [held, setHeld] = useState<string | undefined>(undefined);
  const [gain, setGain] = useState<StageGain | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [loot, setLoot] = useState<ChestLoot | null>(null);
  const [adopting, setAdopting] = useState(false);
  const [profileOpen, setProfileOpen] = useState(false);
  const actionTimer = useRef<number | undefined>(undefined);
  const lastStroke = useRef(0);
  const shelfTop = useRef<HTMLDivElement>(null);

  useEffect(() => () => window.clearTimeout(actionTimer.current), []);

  const perform = useCallback((next: PetAction, ms: number, item?: string) => {
    window.clearTimeout(actionTimer.current);
    setAction(next);
    setHeld(item);
    actionTimer.current = window.setTimeout(() => {
      setAction('idle');
      setHeld(undefined);
    }, ms);
  }, []);

  /** Jedna akcja naraz; błąd serwera (np. brak monet) trafia do toasta. */
  const guarded = useCallback(async (key: string, task: () => Promise<void>): Promise<boolean> => {
    setBusy(key);
    try {
      await task();
      return true;
    } catch (failure) {
      haptic('warning');
      toast({ title: failure instanceof Error ? failure.message : t('Coś poszło nie tak'), variant: 'destructive' });
      return false;
    } finally {
      setBusy(null);
    }
  }, []);

  const selected = useMemo(() => state?.catalog.find(item => item.key === selectedKey) ?? null, [state?.catalog, selectedKey]);

  if (isLoading) {
    return (
      <div className="page">
        <Skeleton className="-mx-4 -mt-2 aspect-[320/220] max-h-[54dvh] w-auto rounded-none" />
        <Skeleton className="mt-4 h-16 w-full" />
        <Skeleton className="mt-4 h-20 w-full" />
        <div className="mt-4 grid grid-cols-3 gap-2">
          {[0, 1, 2].map(tile => (
            <Skeleton key={tile} className="h-36" />
          ))}
        </div>
      </div>
    );
  }

  if (error && !state) {
    return (
      <div className="page">
        <LoadError title={t('Nie udało się wczytać zwierzaka')} onRetry={() => void refresh()} />
      </div>
    );
  }
  if (!state) return null;

  if (!pet || adopting) {
    return (
      <PetAdoption
        state={state}
        first={!pet}
        onAdopt={async (species, name) => {
          await adopt(species, name);
          setAdopting(false);
        }}
        onCancel={() => setAdopting(false)}
      />
    );
  }

  const status = selected && itemStatus(selected, state, pet);
  const tryingOn = Boolean(selected && status && !status.active && (selected.slot || selected.decor));
  const { progress } = pet;

  const showGain = (text: string) => setGain({ id: Date.now(), text });

  /** Otwiera półkę i przewija do jej początku; do wskazanej rzeczy przewija już jej kafel. */
  const openShelf = (next: PetItemCategory, item: PetItem | null = null, reveal = false) => {
    haptic('tap');
    setShelf(next);
    setSelectedKey(item?.key ?? null);
    const marker = shelfTop.current;
    if (!marker || item) return;
    const pinned = marker.getBoundingClientRect().top < parseFloat(getComputedStyle(marker).scrollMarginTop);
    // Po zmianie półki, bo krótsza lista przesuwa koniec strony.
    if (pinned || reveal) requestAnimationFrame(() => marker.scrollIntoView({ behavior: pinned ? 'auto' : 'smooth', block: 'start' }));
  };

  const select = (item: PetItem) => {
    haptic('tap');
    if (item.key === selectedKey) return setSelectedKey(null);
    setSelectedKey(item.key);
    // Zabawkę ze sklepu pupil pokazuje w akcji, zanim ją kupisz.
    if (item.category === 'toy' && !itemStatus(item, state, pet).owned) perform(TOY_ACTION[item.key] ?? 'cheer', PLAY_MS, item.key);
  };

  const applyItem = async (item: PetItem, active: boolean) => {
    if (item.category === 'food') {
      await feed(item.key);
      perform('eat', EAT_MS, item.key);
      showGain(itemEffect({ hunger: item.hunger, joy: item.joy }));
    } else if (item.category === 'toy') {
      perform(TOY_ACTION[item.key] ?? 'cheer', PLAY_MS, item.key);
      const { joyGained } = await play(item.key);
      if (joyGained > 0) showGain(itemEffect({ joy: joyGained }));
      else toast({ title: t('{name} już się wybawił — radość wzrośnie za chwilę', { name: pet.name }) });
    } else if (item.slot) {
      await equip(item.slot, active ? null : item.key);
      if (active) setSelectedKey(null);
      else perform('cheer', 1500);
    } else if (item.decor === 'background') {
      await setRoom({ background: item.key });
      perform('cheer', 1500);
    } else {
      const { furniture } = state.room;
      await setRoom({ furniture: active ? furniture.filter(key => key !== item.key) : [...furniture, item.key] });
      if (active) setSelectedKey(null);
      else perform('cheer', 1500);
    }
    haptic('success');
  };

  const use = (item: PetItem) => guarded('use', () => applyItem(item, itemStatus(item, state, pet).active));

  /** Zakup od razu trafia na pupila; jedzenie najedzonego czeka w plecaku. */
  const buyAndUse = (item: PetItem) =>
    guarded('buy', async () => {
      await buy(item.key);
      if (item.category === 'food' && !canEat(pet, item)) {
        haptic('success');
        toast({ title: t('{name} w plecaku', { name: tv(item.name) }), variant: 'success' });
        return;
      }
      await applyItem(item, false);
    });

  const restock = (item: PetItem) =>
    guarded('restock', async () => {
      await buy(item.key);
      haptic('success');
      toast({ title: t('{name} w plecaku', { name: tv(item.name) }), variant: 'success' });
    });

  const handleChest = () =>
    guarded('chest', async () => {
      const result = await openChest(state.chests[0].id);
      setLoot(result.loot);
    });

  const closeLoot = () => {
    const item = loot?.kind === 'item' ? state.catalog.find(entry => entry.key === loot.itemKey) : null;
    setLoot(null);
    if (item) openShelf(item.category, item, true);
  };

  const handleStroke = () => {
    // Wtula się, dopóki trwa głaskanie; nie przerywa jedzenia ani zabawy.
    if (action === 'idle' || action === 'pet') perform('pet', 1500);
    if (Date.now() - lastStroke.current > STROKE_EVERY_MS) {
      lastStroke.current = Date.now();
      stroke().catch(() => undefined);
    }
  };

  const openFood = () => openShelf('food', suggestFood(state, pet), true);
  const openToys = () => openShelf('toy', suggestToy(state), true);

  /** Dymek prowadzi do tego, o co pupil prosi w `petLine`. */
  const wishes = {
    food: { label: t('Nakarm'), go: openFood },
    play: { label: t('Pobaw się'), go: openToys },
    workout: { label: t('Do treningów'), go: () => navigate('/athlete/workouts') },
  };
  const wanted = pet.mood === 'sleepy' ? 'workout' : pet.thought;
  const wish = wanted && wishes[wanted];

  const busyLine = actionLine(action);
  // Przymierzane meble i tła wiszą tam, gdzie dymek, więc wtedy pupil milczy.
  const bubble =
    tryingOn && selected?.decor ? null : busyLine ? (
      <StageBubble>{busyLine}</StageBubble>
    ) : tryingOn ? (
      <StageBubble>{t('I jak wyglądam?')}</StageBubble>
    ) : (
      <StageBubble action={selected ? null : wish?.label} onAction={wish?.go}>
        {petLine(pet)}
      </StageBubble>
    );

  return (
    <div className="page">
      <StageFrame tour="pet-stage">
        <PetStage
          pet={pet}
          look={lookWith(selected, state, pet)}
          balance={state.balance}
          action={action}
          held={held}
          bubble={bubble}
          gain={gain}
          chests={state.chests.length}
          chestBusy={busy === 'chest'}
          onOpenChest={() => void handleChest()}
          onStroke={handleStroke}
          onPoke={() => action === 'idle' && perform('cheer', 800)}
        />
      </StageFrame>

      <button
        type="button"
        onClick={() => {
          haptic('tap');
          setProfileOpen(true);
        }}
        className="row-tap block w-full pb-3 pt-4 text-left"
        aria-label={t('Karta zwierzaka: {name}', { name: pet.name })}
      >
        <span className="flex items-end justify-between gap-4">
          <span className="min-w-0">
            <span className="eyebrow block truncate">
              {tv(pet.speciesName)} · {MOOD_LABEL[pet.mood]}
            </span>
            <span className="font-poster mt-1.5 block truncate pt-0.5 text-[2.25rem]">{pet.name}</span>
          </span>
          <span className="flex shrink-0 items-end gap-2">
            <span className="text-right">
              <span className="eyebrow block">{STAGE_LABEL[progress.stage]}</span>
              <span className="num mt-2 block text-[2rem]">
                <span className="text-[0.5em] text-muted-foreground">{t('Poz.')} </span>
                {progress.level}
              </span>
            </span>
            <RowChevron className="mb-2" />
          </span>
        </span>
        {progress.nextStage && (
          <>
            <Progress aria-hidden size="sm" className="mt-2.5" value={progress.stageProgress * 100} />
            <span className="mt-1.5 block text-xs tabular-nums text-muted-foreground">
              {t('{xp} XP do etapu {stage}', { xp: formatNumber(progress.xpToNextStage), stage: STAGE_LABEL[progress.nextStage] })}
            </span>
          </>
        )}
      </button>

      <div data-tour="pet-needs">
        <PetNeeds pet={pet} onFeed={openFood} onPlay={openToys} />
      </div>

      <div ref={shelfTop} aria-hidden style={{ scrollMarginTop: 'calc(var(--app-top) + var(--stage-h, 0px))' }} />
      <Tabs value={shelf} onValueChange={next => openShelf(next as PetItemCategory)}>
        <TabsList data-tour="pet-shelf-tabs" className="sticky top-[calc(var(--stage-h,0px)-1px)] z-10 -mx-4 flex h-12 bg-background px-4">
          {SHELVES.map(entry => (
            <TabsTrigger key={entry} value={entry} className="flex-1 px-1">
              {CATEGORY_META[entry].label}
            </TabsTrigger>
          ))}
        </TabsList>
        {SHELVES.map(entry => (
          <TabsContent key={entry} data-tour="pet-shelf" value={entry} className="mt-4">
            <PetShelf category={entry} state={state} pet={pet} selectedKey={selectedKey} onSelect={select} />
          </TabsContent>
        ))}
      </Tabs>

      <p className="mt-5 text-xs leading-snug text-muted-foreground">
        {t('FitCoiny zdobywasz za objętość treningów i kilometry. Trzy treningi w tygodniu włączają mnożnik, a rekord życiowy daje skrzynię.')}
      </p>

      {selected && (
        <>
          {/* Miejsce na pasek, żeby nie zasłonił ostatniego rzędu. */}
          <div aria-hidden className="h-20" />
          <div className="app-column fixed inset-x-0 bottom-[var(--app-bottom)] z-30 px-3 pb-2 group-has-[#mini-player]/chrome:bottom-[calc(var(--app-bottom)+4rem)]">
            <div data-tour="pet-actions" className="animate-slide-in-up">
              <PetActionBar
                item={selected}
                state={state}
                pet={pet}
                busy={busy !== null}
                onUse={() => void use(selected)}
                onBuy={() => void buyAndUse(selected)}
                onRestock={() => void restock(selected)}
                onClose={() => setSelectedKey(null)}
              />
            </div>
          </div>
        </>
      )}

      <PetProfileSheet
        open={profileOpen}
        onOpenChange={setProfileOpen}
        state={state}
        pet={pet}
        busy={busy !== null}
        onRename={name => guarded('rename', async () => void (await rename(name)))}
        onSwitch={petId => {
          setSelectedKey(null);
          void guarded('switch', async () => void (await switchPet(petId)));
        }}
        onAdopt={() => {
          setProfileOpen(false);
          setAdopting(true);
        }}
      />

      <AnimatePresence>{loot && <ChestReveal loot={loot} onClose={closeLoot} />}</AnimatePresence>
    </div>
  );
}
