'use client';

import { Suspense, useState, useRef } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useForm, useFieldArray } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { format, formatDistanceToNow } from 'date-fns';
import { pl } from 'date-fns/locale';
import Image from '@/components/ui/app-image';

import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import type { Goal, Achievement } from '@/lib/types';
import { PlusCircle, Target, Calendar as CalendarIcon, Loader2, Trophy, Upload, MoreVertical, Edit, Trash2, Medal, Gift, Crown, RefreshCw } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogDescription,
  DialogFooter,
  DialogClose,
} from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { Calendar } from '@/components/ui/calendar';
import { cn } from '@/lib/utils';
import { useToast } from '@/hooks/use-toast';
import { useUser, useCollection, useCreateDoc, useUpdateDoc, useDeleteDoc } from '@/lib/db-hooks';
import { Skeleton } from '@/components/ui/skeleton';
import { Textarea } from '@/components/ui/textarea';
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from '@/components/ui/carousel';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useAchievements, useGamificationProfile, useLeaderboard, useRewards } from '@/hooks/useGamification';
import {
  AchievementsGrid,
  GamificationStatsCard,
  LeaderboardCard,
  RewardsGrid,
  AchievementNotification,
  useAchievementNotifications,
} from '@/components/gamification';

// --- SCHEMAS ---

const goalSchema = z.object({
  title: z.string().min(1, 'Tytuł jest wymagany.'),
  target: z.coerce.number().positive('Cel musi być liczbą dodatnią.'),
  current: z.coerce.number().min(0, 'Aktualna wartość nie może być ujemna.'),
  unit: z.string().min(1, 'Jednostka jest wymagana (np. kg, km, powtórzenia).'),
  deadline: z.date({
    required_error: 'Termin jest wymagany.',
  }),
});

const achievementSchema = z.object({
  title: z.string().min(1, 'Tytuł jest wymagany.'),
  description: z.string().optional(),
  date: z.date({
    required_error: 'Data jest wymagana.',
  }),
  photos: z.array(z.instanceof(File)).optional(),
});

type GoalFormValues = z.infer<typeof goalSchema>;
type AchievementFormValues = z.infer<typeof achievementSchema>;


// --- GOAL FORM ---
function GoalForm({ onFormSubmit, goal, onDialogClose }: { onFormSubmit: (data: GoalFormValues) => Promise<void>, goal?: Goal | null, onDialogClose: () => void }) {
  const isEditMode = !!goal;

  const form = useForm<GoalFormValues>({
    resolver: zodResolver(goalSchema),
    defaultValues: isEditMode && goal ? {
      title: goal.title,
      target: goal.target,
      current: goal.current,
      unit: goal.unit,
      deadline: new Date(goal.deadline),
    } : {
      title: '',
      target: 100,
      current: 0,
      unit: 'kg',
      deadline: undefined,
    },
  });

  const handleSubmit = async (data: GoalFormValues) => {
    try {
      await onFormSubmit(data);
      form.reset();
      onDialogClose();
    } catch (error) {
      // Error is already handled by onFormSubmit, just prevent dialog from closing
      console.error('Error submitting goal:', error);
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(handleSubmit)} className="space-y-4">
        <DialogHeader>
          <DialogTitle className="font-headline">{isEditMode ? "Edytuj Cel" : "Ustaw Nowy Cel"}</DialogTitle>
          <DialogDescription>
            {isEditMode ? "Zaktualizuj szczegóły swojego celu." : "Zdefiniuj swój następny cel i pozostań zmotywowany."}
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-4">
          <FormField
            control={form.control}
            name="title"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Tytuł Celu</FormLabel>
                <FormControl>
                  <Input placeholder="np. Wyciskanie na ławce 100kg" {...field} disabled={form.formState.isSubmitting} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <div className="grid grid-cols-3 gap-4">
            <FormField
              control={form.control}
              name="current"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Aktualnie</FormLabel>
                  <FormControl>
                    <Input type="number" {...field} disabled={form.formState.isSubmitting} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="target"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Cel</FormLabel>
                  <FormControl>
                    <Input type="number" {...field} disabled={form.formState.isSubmitting} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
            <FormField
              control={form.control}
              name="unit"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Jednostka</FormLabel>
                  <FormControl>
                    <Input placeholder="kg, km, powt." {...field} disabled={form.formState.isSubmitting} />
                  </FormControl>
                  <FormMessage />
                </FormItem>
              )}
            />
          </div>
          <FormField
            control={form.control}
            name="deadline"
            render={({ field }) => (
              <FormItem className="flex flex-col">
                <FormLabel>Termin</FormLabel>
                <Popover>
                  <PopoverTrigger asChild>
                    <FormControl>
                      <Button
                        variant={'outline'}
                        className={cn(
                          'w-full pl-3 text-left font-normal',
                          !field.value && 'text-muted-foreground'
                        )}
                        disabled={form.formState.isSubmitting}
                      >
                        {field.value ? (
                          format(field.value, 'PPP', { locale: pl })
                        ) : (
                          <span>Wybierz datę</span>
                        )}
                        <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                      </Button>
                    </FormControl>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar
                      locale={pl}
                      mode="single"
                      selected={field.value}
                      onSelect={field.onChange}
                      disabled={(date) => date < new Date() || form.formState.isSubmitting}
                      initialFocus
                    />
                  </PopoverContent>
                </Popover>
                <FormMessage />
              </FormItem>
            )}
          />
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="secondary" disabled={form.formState.isSubmitting}>
              Anuluj
            </Button>
          </DialogClose>
          <Button type="submit" disabled={form.formState.isSubmitting}>
            {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            {isEditMode ? "Zapisz Zmiany" : "Zapisz Cel"}
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
}

// --- ADD ACHIEVEMENT FORM ---
function AddAchievementForm({ onAchievementAdded }: { onAchievementAdded: () => void }) {
  const { user } = useUser();
  const { toast } = useToast();
  const { createDoc, isLoading } = useCreateDoc();
  const [photoPreviews, setPhotoPreviews] = useState<string[]>([]);
  const photoInputRef = useRef<HTMLInputElement>(null);

  const form = useForm<AchievementFormValues>({
    resolver: zodResolver(achievementSchema),
    defaultValues: {
      title: '',
      description: '',
      date: new Date(),
      photos: [],
    }
  });

  const { fields, append, remove } = useFieldArray({
    control: form.control,
    name: "photos"
  });

  const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files) {
      const files = Array.from(e.target.files);
      const newPreviews = files.map(file => URL.createObjectURL(file));
      setPhotoPreviews(prev => [...prev, ...newPreviews]);
      files.forEach(file => append(file));
    }
  };

  const uploadPhotos = async (photos: File[]): Promise<string[]> => {
    if (!user) return [];
    const uploadPromises = photos.map(async (photo) => {
      const formData = new FormData();
      formData.append('file', photo);
      const response = await fetch('/api/upload', {
        method: 'POST',
        body: formData,
      });
      const data = await response.json();
      return data.url as string; // Public /upload-data/... path
    });
    return Promise.all(uploadPromises);
  };

  async function onSubmit(data: AchievementFormValues) {
    if (!user) return;

    let photoURLs: string[] = [];
    if (data.photos && data.photos.length > 0) {
      try {
        photoURLs = await uploadPhotos(data.photos);
      } catch (error) {
        console.error("Error uploading photos: ", error);
        toast({
          title: 'Błąd przesyłania zdjęć',
          description: 'Nie udało się przesłać wszystkich zdjęć. Spróbuj ponownie.',
          variant: 'destructive',
        });
        return; // Stop submission if photo upload fails
      }
    } else {
      photoURLs.push(`https://picsum.photos/seed/${data.title}/400/300`);
    }

    const newAchievementData = {
      title: data.title,
      description: data.description || '',
      date: data.date.toISOString(),
      photoURLs,
      ownerId: user.uid,
    };

    try {
      await createDoc('achievements', newAchievementData);
      toast({
        title: 'Trofeum Dodane!',
        description: `Twoje osiągnięcie "${data.title}" zostało dodane do galerii.`,
      });
      form.reset();
      setPhotoPreviews([]);
      onAchievementAdded();
    } catch (error) {
      console.error("Error adding achievement:", error);
      toast({ title: "Błąd", description: "Nie udało się dodać trofeum.", variant: "destructive" });
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <DialogHeader>
          <DialogTitle className="font-headline">Dodaj Nowe Trofeum</DialogTitle>
          <DialogDescription>
            Udokumentuj swoje osiągnięcie, aby zapamiętać ten moment.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-4">
          <FormField
            control={form.control}
            name="title"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Tytuł Osiągnięcia</FormLabel>
                <FormControl>
                  <Input placeholder="np. Ukończony maraton" {...field} disabled={form.formState.isSubmitting} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="date"
            render={({ field }) => (
              <FormItem className="flex flex-col">
                <FormLabel>Data Osiągnięcia</FormLabel>
                <Popover>
                  <PopoverTrigger asChild>
                    <FormControl>
                      <Button
                        variant={'outline'}
                        className={cn('w-full pl-3 text-left font-normal', !field.value && 'text-muted-foreground')}
                        disabled={form.formState.isSubmitting}
                      >
                        {field.value ? format(field.value, 'PPP', { locale: pl }) : <span>Wybierz datę</span>}
                        <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                      </Button>
                    </FormControl>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar locale={pl} mode="single" selected={field.value} onSelect={field.onChange} initialFocus />
                  </PopoverContent>
                </Popover>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="description"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Opis (opcjonalnie)</FormLabel>
                <FormControl>
                  <Textarea placeholder="Opisz swoje osiągnięcie..." {...field} disabled={form.formState.isSubmitting} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <div className="space-y-2">
            <FormLabel>Zdjęcia (opcjonalnie)</FormLabel>
            {photoPreviews.length > 0 && (
              <Carousel className="w-full max-w-xs mx-auto">
                <CarouselContent>
                  {photoPreviews.map((src, index) => (
                    <CarouselItem key={index}>
                      <div className="p-1">
                        <div className="relative aspect-video w-full">
                          <Image src={src} alt={`Podgląd zdjęcia ${index + 1}`} layout="fill" objectFit="cover" className="rounded-md" />
                          <Button
                            type="button"
                            variant="destructive"
                            size="icon"
                            className="absolute top-2 right-2 h-6 w-6"
                            onClick={() => {
                              setPhotoPreviews(prev => prev.filter((_, i) => i !== index));
                              remove(index);
                            }}
                          >
                            <Trash2 className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </CarouselItem>
                  ))}
                </CarouselContent>
                <CarouselPrevious />
                <CarouselNext />
              </Carousel>
            )}
            <Button type="button" variant="outline" className="w-full" onClick={() => photoInputRef.current?.click()}>
              <Upload className="mr-2 h-4 w-4" />
              {photoPreviews.length > 0 ? 'Dodaj więcej zdjęć' : 'Dodaj pamiątkowe zdjęcia'}
            </Button>
            <Input type="file" ref={photoInputRef} accept="image/*" onChange={handlePhotoChange} className="hidden" multiple />
          </div>
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="secondary" disabled={isLoading}>Anuluj</Button>
          </DialogClose>
          <Button type="submit" disabled={isLoading}>
            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Zapisz Trofeum
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
}


// --- CONVERT GOAL TO ACHIEVEMENT FORM ---

function ConvertGoalToAchievementForm({ goal, onConverted }: { goal: Goal, onConverted: () => void }) {
  const { user } = useUser();
  const { toast } = useToast();
  const { createDoc, isLoading: isCreating } = useCreateDoc();
  const { deleteDoc, isLoading: isDeleting } = useDeleteDoc();
  const isLoading = isCreating || isDeleting;

  const form = useForm<AchievementFormValues>({
    resolver: zodResolver(achievementSchema),
    defaultValues: {
      title: goal.title,
      description: `Osiągnięto cel: ${goal.target} ${goal.unit}`,
      date: new Date(),
    }
  });

  async function onSubmit(data: AchievementFormValues) {
    if (!user) return;

    const photoURLs = [`https://picsum.photos/seed/${encodeURIComponent(data.title)}/400/300`];

    const newAchievementData = {
      title: data.title,
      description: data.description || '',
      date: data.date.toISOString(),
      photoURLs,
      ownerId: user.uid,
    };

    try {
      // Not transactional, but best effort for this migration
      await createDoc('achievements', newAchievementData);
      await deleteDoc('goals', goal.id);

      toast({
        title: 'Cel Osiągnięty!',
        description: 'Gratulacje! Twój cel został przeniesiony do trofeów.',
      });
      form.reset();
      onConverted();
    } catch (error) {
      console.error("Error converting goal:", error);
      toast({ title: "Błąd", description: "Nie udało się przenieść celu.", variant: "destructive" });
    }
  }

  return (
    <Form {...form}>
      <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-4">
        <DialogHeader>
          <DialogTitle className="font-headline">Gratulacje! Zamień cel w trofeum.</DialogTitle>
          <DialogDescription>
            Dodaj szczegóły i zdjęcie, aby upamiętnić swój sukces.
          </DialogDescription>
        </DialogHeader>

        <div className="grid gap-4 py-4">
          <FormField
            control={form.control}
            name="title"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Tytuł Osiągnięcia</FormLabel>
                <FormControl>
                  <Input {...field} disabled={form.formState.isSubmitting} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="date"
            render={({ field }) => (
              <FormItem className="flex flex-col">
                <FormLabel>Data Osiągnięcia</FormLabel>
                <Popover>
                  <PopoverTrigger asChild>
                    <FormControl>
                      <Button
                        variant={'outline'}
                        className={cn('w-full pl-3 text-left font-normal', !field.value && 'text-muted-foreground')}
                        disabled={form.formState.isSubmitting}
                      >
                        {field.value ? format(field.value, 'PPP', { locale: pl }) : <span>Wybierz datę</span>}
                        <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                      </Button>
                    </FormControl>
                  </PopoverTrigger>
                  <PopoverContent className="w-auto p-0" align="start">
                    <Calendar locale={pl} mode="single" selected={field.value} onSelect={field.onChange} initialFocus />
                  </PopoverContent>
                </Popover>
                <FormMessage />
              </FormItem>
            )}
          />
          <FormField
            control={form.control}
            name="description"
            render={({ field }) => (
              <FormItem>
                <FormLabel>Opis (opcjonalnie)</FormLabel>
                <FormControl>
                  <Textarea placeholder="Opisz swoje osiągnięcie..." {...field} disabled={form.formState.isSubmitting} />
                </FormControl>
                <FormMessage />
              </FormItem>
            )}
          />
          {/* Photo upload UI removed for migration */}
        </div>

        <DialogFooter>
          <DialogClose asChild>
            <Button type="button" variant="secondary" disabled={isLoading}>Anuluj</Button>
          </DialogClose>
          <Button type="submit" disabled={isLoading}>
            {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Zapisz Trofeum
          </Button>
        </DialogFooter>
      </form>
    </Form>
  );
}


// --- MAIN PAGE COMPONENT ---

const TABS = ['goals', 'achievements', 'rewards', 'ranking'] as const;
type GoalsTab = (typeof TABS)[number];
const DEFAULT_TAB: GoalsTab = 'goals';
const isGoalsTab = (value: string | null): value is GoalsTab => TABS.includes(value as GoalsTab);

export default function GoalsAndAchievementsPage() {
  return (
    <Suspense>
      <GoalsAndRewardsContent />
    </Suspense>
  );
}

function GoalsAndRewardsContent() {
  const [isGoalDialogOpen, setGoalDialogOpen] = useState(false);
  const [isAchievementDialogOpen, setAchievementDialogOpen] = useState(false);
  const [goalToConvert, setGoalToConvert] = useState<Goal | null>(null);
  const [goalToDelete, setGoalToDelete] = useState<Goal | null>(null);
  const [editingGoal, setEditingGoal] = useState<Goal | null>(null);
  const { user } = useUser();
  const { toast } = useToast();
  const { createDoc, isLoading: isCreating } = useCreateDoc();
  const { updateDoc, isLoading: isUpdating } = useUpdateDoc();
  const { deleteDoc, isLoading: isDeleting } = useDeleteDoc();

  // Fetch Goals
  const { data: goals, isLoading: goalsLoading, refetch: refetchGoals } = useCollection<Goal>(
    user ? 'goals' : null,
    { ownerId: user?.uid },
  );

  // Fetch Achievements (user trophies)
  const { data: achievements, isLoading: achievementsLoading, refetch: refetchAchievements } = useCollection<Achievement>(
    user ? 'achievements' : null,
    { ownerId: user?.uid },
    { sort: { date: -1 } }
  );

  // Gamification hooks
  const { stats: gamificationStats, isLoading: statsLoading, refreshProfile, checkin } = useGamificationProfile();
  const { achievements: badges, isLoading: badgesLoading, checkAchievements, refreshAchievements: refetchBadges } = useAchievements();
  const { currentNotification, addNotifications, dismissCurrent } = useAchievementNotifications();
  const { rewards, isLoading: rewardsLoading, redeemReward } = useRewards();
  const { leaderboard, isLoading: leaderboardLoading } = useLeaderboard(10);

  const router = useRouter();
  const searchParams = useSearchParams();
  const tabParam = searchParams.get('tab');
  const activeTab: GoalsTab = isGoalsTab(tabParam) ? tabParam : DEFAULT_TAB;
  const setActiveTab = (tab: string) => {
    if (!isGoalsTab(tab)) return;
    router.replace(tab === DEFAULT_TAB ? '/athlete/goals' : `/athlete/goals?tab=${tab}`, { scroll: false });
  };

  const handleCheckin = async () => {
    try {
      const result = await checkin();
      if (result.points > 0) {
        toast({ title: 'Check-in udany!', description: `Zdobyłeś ${result.points} punktów. Seria: ${result.streak} dni.` });
      } else {
        toast({ title: 'Już dzisiaj się zameldowałeś!' });
      }
    } catch (error) {
      toast({ title: 'Błąd', description: 'Nie udało się zapisać check-inu.', variant: 'destructive' });
    }
  };

  const handleCheckAchievements = async () => {
    try {
      const result = await checkAchievements();
      if (result?.newAchievements?.length > 0) {
        addNotifications(result.newAchievements);
        toast({ title: 'Nowe odznaki!', description: `Odblokowałeś ${result.newAchievements.length} nowych odznak!` });
        refreshProfile();
        refetchBadges();
      } else {
        toast({ title: 'Brak nowych osiągnięć do odblokowania.' });
      }
    } catch (error) {
      toast({ title: 'Błąd', description: 'Nie udało się sprawdzić osiągnięć.', variant: 'destructive' });
    }
  };

  const isLoading = goalsLoading || achievementsLoading;

  const handleGoalDialogClose = () => {
    setEditingGoal(null);
    setGoalDialogOpen(false);
  };

  const handleGoalFormSubmit = async (data: GoalFormValues) => {
    if (!user) return;

    try {
      if (editingGoal) {
        const updatedGoalData = { ...data, deadline: data.deadline.toISOString() };
        await updateDoc('goals', editingGoal.id, updatedGoalData);
        toast({ title: 'Cel Zaktualizowany!', description: `Twój cel "${data.title}" został zmieniony.` });
      } else {
        const newGoalData = { ...data, deadline: data.deadline.toISOString(), ownerId: user.uid };
        await createDoc('goals', newGoalData);
        toast({ title: 'Cel Ustawiony!', description: `Twój nowy cel "${data.title}" został dodany.` });
      }
      refetchGoals();
    } catch (error) {
      toast({ title: "Błąd", description: "Nie udało się zapisać celu.", variant: "destructive" });
      throw error; // Re-throw to prevent dialog from closing
    }
  };

  const handleAchievementAdded = () => {
    setAchievementDialogOpen(false);
    refetchAchievements();
  }

  const handleGoalConverted = async () => {
    setGoalToConvert(null);
    refetchGoals();
    refetchAchievements();
    // Sprawdź nowe odznaki gamifikacji
    try {
      const result = await checkAchievements();
      if (result?.newAchievements?.length > 0) {
        addNotifications(result.newAchievements);
        toast({
          title: 'Nowe odznaki!',
          description: `Odblokowałeś ${result.newAchievements.length} nowych odznak!`,
        });
      }
      refreshProfile();
      refetchBadges();
    } catch (error) {
      console.error('Error checking achievements:', error);
    }
  };

  const handleDeleteGoal = async () => {
    if (!goalToDelete || !user) return;
    try {
      await deleteDoc('goals', goalToDelete.id);
      toast({ title: "Cel usunięty", variant: "destructive" });
      setGoalToDelete(null);
      refetchGoals();
    } catch (error) {
      toast({ title: "Błąd", description: "Nie udało się usunąć celu.", variant: "destructive" });
    }
  };

  return (
    <AlertDialog>
      {/* Achievement unlock notification */}
      <AchievementNotification
        achievement={currentNotification}
        onClose={dismissCurrent}
      />
      <div className="container mx-auto p-4 md:p-8">
        {/* --- Header --- */}
        <div className="mb-6 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <h1 className="font-headline text-3xl font-bold">Cele i nagrody</h1>
          <div className="flex flex-wrap gap-2">
            <Button variant="outline" onClick={handleCheckin}>
              <Target className="mr-2 h-4 w-4" />
              Dzienny Check-in
            </Button>
            <Button variant="outline" onClick={() => refreshProfile()}>
              <RefreshCw className="mr-2 h-4 w-4" />
              Odśwież
            </Button>
            <Button onClick={() => { setEditingGoal(null); setGoalDialogOpen(true); }}>
              <PlusCircle className="mr-2 h-4 w-4" />
              Ustaw Nowy Cel
            </Button>
          </div>
        </div>

        <div className="mb-8">
          <GamificationStatsCard stats={gamificationStats} isLoading={statsLoading} />
        </div>

        <Tabs value={activeTab} onValueChange={setActiveTab} className="space-y-6">
          <TabsList className="grid w-full grid-cols-4">
            <TabsTrigger value="goals" className="flex items-center gap-2">
              <Target className="h-4 w-4" />
              Cele
            </TabsTrigger>
            <TabsTrigger value="achievements" className="flex items-center gap-2">
              <Trophy className="h-4 w-4" />
              Osiągnięcia
            </TabsTrigger>
            <TabsTrigger value="rewards" className="flex items-center gap-2">
              <Gift className="h-4 w-4" />
              Nagrody
            </TabsTrigger>
            <TabsTrigger value="ranking" className="flex items-center gap-2">
              <Crown className="h-4 w-4" />
              Ranking
            </TabsTrigger>
          </TabsList>

          <TabsContent value="goals">
            {/* --- Active Goals Section --- */}
            <section>
              <h2 className="mb-4 font-headline text-2xl font-semibold">Aktywne Cele</h2>
              <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
                {isLoading ? (
                  Array.from({ length: 3 }).map((_, i) => (
                    <Card key={i} className="flex flex-col">
                      <CardHeader><Skeleton className="h-6 w-3/4" /><Skeleton className="h-4 w-1/2 mt-2" /></CardHeader>
                      <CardContent className="flex-grow space-y-2"><Skeleton className="h-8 w-1/2 mx-auto" /><Skeleton className="h-4 w-full" /></CardContent>
                      <CardFooter><Skeleton className="h-4 w-1/3 mx-auto" /></CardFooter>
                    </Card>
                  ))
                ) : goals?.map((goal) => {
                  const progress = Math.min((goal.current / goal.target) * 100, 100);
                  const isCompleted = progress >= 100;
                  return (
                    <Card key={goal.id} className="flex flex-col">
                      <CardHeader>
                        <div className="flex items-start justify-between">
                          <div>
                            <CardTitle className="font-headline">{goal.title}</CardTitle>
                            <CardDescription>Termin: {format(new Date(goal.deadline), 'd MMM yyyy', { locale: pl })}</CardDescription>
                          </div>
                          <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                              <Button variant="ghost" size="icon" className="h-8 w-8 -mt-2 -mr-2">
                                <MoreVertical className="h-4 w-4" />
                              </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end">
                              <DropdownMenuItem onClick={() => { setEditingGoal(goal); setGoalDialogOpen(true); }}>
                                <Edit className="mr-2 h-4 w-4" />
                                <span>Edytuj</span>
                              </DropdownMenuItem>
                              <AlertDialogTrigger asChild>
                                <DropdownMenuItem onSelect={(e) => e.preventDefault()} onClick={() => setGoalToDelete(goal)}>
                                  <Trash2 className="mr-2 h-4 w-4 text-destructive" />
                                  <span className="text-destructive">Usuń</span>
                                </DropdownMenuItem>
                              </AlertDialogTrigger>
                            </DropdownMenuContent>
                          </DropdownMenu>
                        </div>
                      </CardHeader>
                      <CardContent className="flex-grow">
                        <div className="mb-2 flex items-baseline justify-center gap-2">
                          <span className="text-4xl font-bold">{goal.current.toLocaleString()}</span>
                          <span className="text-muted-foreground">/ {goal.target.toLocaleString()} {goal.unit}</span>
                        </div>
                        <Progress value={progress} aria-label={`${goal.title} postęp`} className={isCompleted ? '[&>div]:bg-green-500' : ''} />
                        <p className="text-center text-sm text-muted-foreground mt-2">{progress.toFixed(0)}% ukończono</p>
                      </CardContent>
                      <CardFooter className="flex-col gap-2">
                        {isCompleted ? (
                          <Button onClick={() => setGoalToConvert(goal)} className="w-full bg-green-600 hover:bg-green-700">
                            <Trophy className="mr-2 h-4 w-4" /> Zamień w Trofeum
                          </Button>
                        ) : (
                          <p className="text-xs text-muted-foreground w-full text-center">
                            Pozostało {formatDistanceToNow(new Date(goal.deadline), { locale: pl, addSuffix: true })}
                          </p>
                        )}
                      </CardFooter>
                    </Card>
                  );
                })}

                <Card onClick={() => { setEditingGoal(null); setGoalDialogOpen(true); }} className="flex flex-col items-center justify-center border-dashed hover:border-primary hover:bg-secondary/30 transition-colors cursor-pointer min-h-[280px]">
                  <CardContent className="text-center p-6">
                    <PlusCircle className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
                    <h3 className="font-headline text-xl font-semibold mb-2">Stwórz Nowy Cel</h3>
                    <p className="text-muted-foreground mb-4">Zdefiniuj swój następny cel i pozostań zmotywowany.</p>
                    <Button variant="outline">Ustaw Nowy Cel</Button>
                  </CardContent>
                </Card>
              </div>
            </section>
          </TabsContent>

          <TabsContent value="achievements">
            {/* --- Gamification Badges Section --- */}
            <section className="mb-12">
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-headline text-2xl font-semibold flex items-center gap-2">
                  <Medal className="h-6 w-6 text-yellow-500" />
                  Odznaki
                </h2>
                <Button variant="outline" size="sm" onClick={handleCheckAchievements}>
                  Sprawdź nowe osiągnięcia
                </Button>
              </div>

              {/* Badges Grid */}
              {badgesLoading ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {Array.from({ length: 3 }).map((_, i) => (
                    <Card key={i} className="animate-pulse">
                      <CardHeader><div className="h-6 bg-muted rounded w-3/4"></div></CardHeader>
                      <CardContent><div className="h-4 bg-muted rounded w-full mb-2"></div><div className="h-3 bg-muted rounded w-full"></div></CardContent>
                    </Card>
                  ))}
                </div>
              ) : badges.length === 0 ? (
                <Card className="flex flex-col items-center justify-center border-dashed py-12">
                  <CardContent className="text-center">
                    <Medal className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
                    <h3 className="font-headline text-xl font-semibold mb-2">Brak dostępnych odznak</h3>
                    <p className="text-muted-foreground">Zdobywaj odznaki kończąc cele i treningi!</p>
                  </CardContent>
                </Card>
              ) : (
                <AchievementsGrid achievements={badges} />
              )}
            </section>

            {/* --- Achievements Section --- */}
            <section>
              <div className="flex items-center justify-between mb-4">
                <h2 className="font-headline text-2xl font-semibold">Zdobyte Trofea</h2>
                <Button variant="outline" onClick={() => setAchievementDialogOpen(true)}>
                  <PlusCircle className="mr-2 h-4 w-4" /> Dodaj Trofeum
                </Button>
              </div>
              {isLoading ? (
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-96 w-full" />)}
                </div>
              ) : achievements?.length === 0 ? (
                <Card className="flex flex-col items-center justify-center border-dashed py-20">
                  <CardContent className="text-center">
                    <Trophy className="mx-auto h-12 w-12 text-muted-foreground mb-4" />
                    <h3 className="font-headline text-xl font-semibold mb-2">Brak Trofeów</h3>
                    <p className="text-muted-foreground">Osiągnij swoje cele lub dodaj osiągnięcie ręcznie, aby zapełnić tę galerię chwały!</p>
                  </CardContent>
                </Card>
              ) : (
                <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                  {achievements?.map((achievement) => (
                    <Card key={achievement.id} className="overflow-hidden flex flex-col">
                      <Carousel className="w-full">
                        <CarouselContent>
                          {achievement.photoURLs?.map((url, index) => (
                            <CarouselItem key={index}>
                              <div className="relative w-full aspect-4/3">
                                <Image src={url} alt={`${achievement.title} ${index + 1}`} layout="fill" objectFit="cover" />
                              </div>
                            </CarouselItem>
                          ))}
                        </CarouselContent>
                        {achievement.photoURLs && achievement.photoURLs.length > 1 && (
                          <>
                            <CarouselPrevious className="left-4" />
                            <CarouselNext className="right-4" />
                          </>
                        )}
                      </Carousel>
                      <CardHeader>
                        <CardTitle className="font-headline">{achievement.title}</CardTitle>
                        <CardDescription>{format(new Date(achievement.date), 'd MMMM yyyy', { locale: pl })}</CardDescription>
                      </CardHeader>
                      <CardContent className="flex-grow">
                        <p className="text-sm text-muted-foreground">{achievement.description}</p>
                      </CardContent>
                    </Card>
                  ))}
                </div>
              )}
            </section>
          </TabsContent>

          <TabsContent value="rewards" className="space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="font-headline text-2xl font-semibold">Dostępne Nagrody</h2>
              <p className="text-muted-foreground">
                Twoje FitCoins: <span className="font-bold text-yellow-600">{gamificationStats?.currentFitCoins || 0}</span>
              </p>
            </div>
            <RewardsGrid
              rewards={rewards}
              currentBalance={gamificationStats?.currentFitCoins || 0}
              onRedeem={redeemReward}
              isLoading={rewardsLoading}
            />
          </TabsContent>

          <TabsContent value="ranking" className="space-y-4">
            <h2 className="font-headline text-2xl font-semibold">Ranking Globalny</h2>
            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <LeaderboardCard
                leaderboard={leaderboard}
                isLoading={leaderboardLoading}
                currentUserId={user?.uid}
                title="Top 10 Sportowców"
              />
            </div>
          </TabsContent>
        </Tabs>

        {/* --- Dialogs --- */}
        <Dialog open={isGoalDialogOpen} onOpenChange={(isOpen) => { if (!isOpen) handleGoalDialogClose(); else setGoalDialogOpen(true); }}>
          <DialogContent>
            <GoalForm onFormSubmit={handleGoalFormSubmit} goal={editingGoal} onDialogClose={handleGoalDialogClose} />
          </DialogContent>
        </Dialog>

        <Dialog open={isAchievementDialogOpen} onOpenChange={setAchievementDialogOpen}>
          <DialogContent>
            <AddAchievementForm onAchievementAdded={handleAchievementAdded} />
          </DialogContent>
        </Dialog>

        <Dialog open={!!goalToConvert} onOpenChange={() => setGoalToConvert(null)}>
          <DialogContent>
            {goalToConvert && <ConvertGoalToAchievementForm goal={goalToConvert} onConverted={handleGoalConverted} />}
          </DialogContent>
        </Dialog>

        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Czy na pewno chcesz usunąć ten cel?</AlertDialogTitle>
            <AlertDialogDescription>
              Tej operacji nie można cofnąć. To spowoduje trwałe usunięcie celu "{goalToDelete?.title}".
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel onClick={() => setGoalToDelete(null)}>Anuluj</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteGoal} className="bg-destructive hover:bg-destructive/90">Usuń</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </div>
    </AlertDialog>
  );
}

