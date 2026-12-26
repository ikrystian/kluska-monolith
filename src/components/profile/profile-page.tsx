'use client';

import { useState, useMemo } from 'react';
import { useForm, useFieldArray, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Camera, Instagram, Facebook, Twitter, Loader2, Activity, CheckCircle2, XCircle, Footprints, Globe, UserPlus } from 'lucide-react';
import Link from 'next/link';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { placeholderImages } from '@/lib/placeholder-images';
import { useDoc, useCollection, useUser, useUpdateDoc } from '@/lib/db-hooks';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import type { UserProfile, Gym } from '@/lib/types';
import { Skeleton } from '@/components/ui/skeleton';
import { Checkbox } from '@/components/ui/checkbox';
import { ThemeToggle } from '@/components/theme-toggle';
import { Switch } from '@/components/ui/switch';
import { AvatarUploadDialog } from './AvatarUploadDialog';
import { useUserProfile } from '@/contexts/UserProfileContext';
import type { RunningSession, StravaActivity } from '@/lib/types';

const profileSchema = z.object({
  name: z.string().min(1, 'Imię jest wymagane.'),
  email: z.string().email('Nieprawidłowy adres email.'),
  socialLinks: z.object({
    instagram: z.string().url().or(z.literal('')),
    facebook: z.string().url().or(z.literal('')),
    twitter: z.string().url().or(z.literal('')),
  }).optional(),
  favoriteGymIds: z.array(z.string()).optional(),
});

type ProfileFormValues = z.infer<typeof profileSchema>;

export function ProfilePage() {
  const { toast } = useToast();
  const { user } = useUser();
  const avatarImage = placeholderImages.find((img) => img.id === 'avatar-male');
  const [isAvatarDialogOpen, setIsAvatarDialogOpen] = useState(false);
  const [isDisconnecting, setIsDisconnecting] = useState(false);

  const { data: userProfile, isLoading: profileLoading, refetch } = useDoc<UserProfile>('users', user?.uid || null);
  const { refetch: refetchProfileContext } = useUserProfile();

  const { data: allGyms, isLoading: gymsLoading } = useCollection<Gym>('gyms');

  // Fetch running sessions and Strava activities
  const { data: runningSessions } = useCollection<RunningSession>(
    user ? 'runningSessions' : null,
    { ownerId: user?.uid }
  );
  const { data: stravaActivities } = useCollection<StravaActivity>(
    user ? 'stravaActivities' : null,
    { ownerId: user?.uid }
  );

  // Calculate total running distance
  const totalRunningKm = useMemo(() => {
    let total = 0;
    // Add manual running sessions
    if (runningSessions) {
      total += runningSessions.reduce((sum, session) => sum + session.distance, 0);
    }
    // Add Strava activities (convert meters to km)
    if (stravaActivities) {
      total += stravaActivities.reduce((sum, activity) => sum + (activity.distance / 1000), 0);
    }
    return total;
  }, [runningSessions, stravaActivities]);

  const EARTH_EQUATOR_KM = 40075;
  const earthPercentage = (totalRunningKm / EARTH_EQUATOR_KM) * 100;

  const form = useForm<ProfileFormValues>({
    resolver: zodResolver(profileSchema),
    values: {
      name: userProfile?.name || '',
      email: userProfile?.email || '',
      socialLinks: {
        instagram: userProfile?.socialLinks?.instagram || '',
        facebook: userProfile?.socialLinks?.facebook || '',
        twitter: userProfile?.socialLinks?.twitter || '',
      },
      favoriteGymIds: userProfile?.favoriteGymIds || [],
    }
  });

  const isLoading = profileLoading || gymsLoading;
  const { updateDoc } = useUpdateDoc();

  const isStravaConnected = !!userProfile?.stravaConnected;

  const handleDisconnectStrava = async () => {
    setIsDisconnecting(true);
    try {
      const response = await fetch('/api/strava/disconnect', {
        method: 'POST',
      });

      if (!response.ok) {
        throw new Error('Failed to disconnect Strava');
      }

      await refetch();
      toast({
        title: 'Sukces!',
        description: 'Strava została odłączona.',
      });
    } catch (error) {
      toast({
        title: 'Błąd!',
        description: 'Nie udało się odłączyć Strava.',
        variant: 'destructive',
      });
    } finally {
      setIsDisconnecting(false);
    }
  };

  const handleAvatarUpload = async (url: string) => {
    if (!user || !userProfile) return;
    try {
      await updateDoc('users', user.uid, { ...userProfile, avatarUrl: url });
      refetch();
      refetchProfileContext();
    } catch (error) {
      toast({
        title: 'Błąd!',
        description: 'Nie udało się zapisać avatara.',
        variant: 'destructive',
      });
    }
  };

  const onSubmit = async (data: ProfileFormValues) => {
    if (!user || !userProfile) {
      toast({
        title: 'Wymagane założenie konta',
        description: 'Te dane zostaną zapisane po założeniu konta.',
        variant: 'destructive',
      });
      return;
    }

    const updatedData: UserProfile = {
      ...userProfile,
      ...data
    };

    try {
      await updateDoc('users', user.uid, updatedData);
      toast({
        title: 'Sukces!',
        description: 'Twój profil został zaktualizowany.',
      });
    } catch (error) {
      toast({
        title: 'Błąd!',
        description: 'Nie udało się zaktualizować profilu.',
        variant: 'destructive',
      });
    }
  };

  const getInitials = (name: string | undefined) => {
    if (!name) return 'U';
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase();
  };

  return (
    <div className="container mx-auto p-4 md:p-8">
      <h1 className="mb-6 font-headline text-3xl font-bold">Twój Profil</h1>

      {!user && (
        <Card className="mb-6 border-amber-500/40 bg-amber-500/10 dark:bg-amber-500/15">
          <CardContent className="p-4 sm:p-6 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="p-2.5 rounded-full bg-amber-500/20 text-amber-600 dark:text-amber-400 shrink-0">
                <UserPlus className="h-6 w-6" />
              </div>
              <div>
                <h3 className="font-headline font-semibold text-lg text-amber-950 dark:text-amber-100">
                  Wymagane założenie konta
                </h3>
                <p className="text-sm text-amber-900/80 dark:text-amber-200/80">
                  Przeglądasz profil w trybie gościa. Te dane zostaną zapisane po założeniu konta.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 w-full sm:w-auto shrink-0">
              <Button asChild variant="default" className="flex-1 sm:flex-initial font-bold">
                <Link href="/register">Załóż konto</Link>
              </Button>
              <Button asChild variant="outline" className="flex-1 sm:flex-initial">
                <Link href="/login">Zaloguj się</Link>
              </Button>
            </div>
          </CardContent>
        </Card>
      )}
      <div className="grid gap-8 md:grid-cols-3">
        <div className="md:col-span-1">
          <Card>
            <CardContent className="flex flex-col items-center p-6 text-center">
              <Avatar className="mb-4 h-24 w-24 border-2 border-primary">
                {userProfile?.avatarUrl ? (
                  <AvatarImage src={userProfile.avatarUrl} alt="Awatar użytkownika" />
                ) : avatarImage ? (
                  <AvatarImage src={avatarImage.imageUrl} alt="Awatar użytkownika" />
                ) : null}
                <AvatarFallback>
                  {isLoading ? <Skeleton className="h-full w-full" /> : getInitials(userProfile?.name)}
                </AvatarFallback>
              </Avatar>
              {isLoading ? (
                <>
                  <Skeleton className="h-8 w-3/4" />
                  <Skeleton className="mt-2 h-5 w-1/2" />
                </>
              ) : (
                <>
                  <h2 className="font-headline text-2xl font-semibold">{userProfile?.name}</h2>
                  <p className="text-muted-foreground capitalize">{userProfile?.role}</p>
                </>
              )}
              <Button variant="outline" size="sm" className="mt-4" onClick={() => setIsAvatarDialogOpen(true)}>
                <Camera className="mr-2 h-4 w-4" />
                Zmień zdjęcie
              </Button>
              <AvatarUploadDialog
                open={isAvatarDialogOpen}
                onOpenChange={setIsAvatarDialogOpen}
                onUploadComplete={handleAvatarUpload}
                currentAvatarUrl={userProfile?.avatarUrl}
              />
            </CardContent>
          </Card>

          {/* Running Statistics Card */}
          <Card className="mt-8">
            <CardContent className="p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="p-2 rounded-lg bg-primary/10">
                  <Footprints className="h-6 w-6 text-primary" />
                </div>
                <div>
                  <h3 className="font-semibold text-lg">Statystyki Biegowe</h3>
                  <p className="text-sm text-muted-foreground">Łącznie przebiegli</p>
                </div>
              </div>

              <div className="space-y-4">
                <div>
                  <div className="flex items-baseline gap-2">
                    <span className="text-4xl font-bold text-primary">{totalRunningKm.toFixed(2)}</span>
                    <span className="text-xl text-muted-foreground">km</span>
                  </div>
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between text-sm">
                    <div className="flex items-center gap-2">
                      <Globe className="h-4 w-4 text-blue-500" />
                      <span className="text-muted-foreground">Szerokość Ziemi na równiku</span>
                    </div>
                    <span className="font-medium">{EARTH_EQUATOR_KM.toLocaleString()} km</span>
                  </div>

                  <div className="w-full bg-secondary rounded-full h-3 overflow-hidden">
                    <div
                      className="h-full bg-gradient-to-r from-blue-500 to-green-500 transition-all duration-500"
                      style={{ width: `${Math.min(earthPercentage, 100)}%` }}
                    />
                  </div>

                  <div className="flex justify-between items-center text-xs text-muted-foreground">
                    <span>{earthPercentage.toFixed(2)}% szerokości Ziemi</span>
                    {earthPercentage >= 100 && (
                      <span className="text-green-600 font-semibold">🎉 Okrążono Ziemię!</span>
                    )}
                    {earthPercentage < 100 && (
                      <span>Pozostało: {(EARTH_EQUATOR_KM - totalRunningKm).toFixed(0)} km</span>
                    )}
                  </div>
                </div>
              </div>
            </CardContent>
          </Card>
        </div>
        <div className="md:col-span-2">
          <Form {...form}>
            <form onSubmit={form.handleSubmit(onSubmit)}>
              <Card>
                <CardHeader>
                  <CardTitle className="font-headline">Informacje o Koncie</CardTitle>
                  <CardDescription>
                    Zaktualizuj swoje dane osobowe i ustawienia.
                  </CardDescription>
                </CardHeader>
                <CardContent className="space-y-6">
                  {isLoading ? (
                    <div className="space-y-6">
                      <Skeleton className="h-10 w-full" />
                      <Skeleton className="h-10 w-full" />
                    </div>
                  ) : (
                    <>
                      <FormField
                        control={form.control}
                        name="name"
                        render={({ field }) => (
                          <FormItem>
                            <FormLabel>Imię i Nazwisko</FormLabel>
                            <FormControl>
                              <Input {...field} />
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
                            <FormLabel>Adres Email</FormLabel>
                            <FormControl>
                              <Input type="email" {...field} />
                            </FormControl>
                            <FormMessage />
                          </FormItem>
                        )}
                      />
                    </>
                  )}

                  <div className="space-y-4 pt-4">
                    <h3 className="font-semibold">Media Społecznościowe</h3>
                    {isLoading ? (
                      <div className="space-y-4">
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-10 w-full" />
                        <Skeleton className="h-10 w-full" />
                      </div>
                    ) : (
                      <>
                        <FormField
                          control={form.control}
                          name="socialLinks.instagram"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="flex items-center gap-2">
                                <Instagram className="h-4 w-4" /> Instagram
                              </FormLabel>
                              <FormControl>
                                <Input placeholder="https://instagram.com/twojprofil" {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="socialLinks.facebook"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="flex items-center gap-2">
                                <Facebook className="h-4 w-4" /> Facebook
                              </FormLabel>
                              <FormControl>
                                <Input placeholder="https://facebook.com/twojprofil" {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                        <FormField
                          control={form.control}
                          name="socialLinks.twitter"
                          render={({ field }) => (
                            <FormItem>
                              <FormLabel className="flex items-center gap-2">
                                <Twitter className="h-4 w-4" /> Twitter / X
                              </FormLabel>
                              <FormControl>
                                <Input placeholder="https://x.com/twojprofil" {...field} />
                              </FormControl>
                              <FormMessage />
                            </FormItem>
                          )}
                        />
                      </>
                    )}
                  </div>

                  <div className="space-y-4 pt-4 border-t">
                    <h3 className="font-semibold flex items-center gap-2">
                      <Activity className="h-5 w-5 text-[#FC4C02]" />
                      Integracja Strava
                    </h3>
                    {isLoading ? (
                      <Skeleton className="h-20 w-full" />
                    ) : isStravaConnected ? (
                      <div className="rounded-lg border bg-muted/50 p-4">
                        <div className="flex items-start justify-between">
                          <div className="flex items-center gap-3">
                            <CheckCircle2 className="h-6 w-6 text-green-500" />
                            <div>
                              <p className="font-medium">Połączono ze Strava</p>
                              <p className="text-sm text-muted-foreground">
                                Twoje aktywności biegowe są synchronizowane
                              </p>
                            </div>
                          </div>
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={handleDisconnectStrava}
                            disabled={isDisconnecting}
                          >
                            {isDisconnecting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Odłącz
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div className="rounded-lg border p-4">
                        <div className="flex items-start justify-between">
                          <div className="flex items-center gap-3">
                            <XCircle className="h-6 w-6 text-muted-foreground" />
                            <div>
                              <p className="font-medium">Nie połączono</p>
                              <p className="text-sm text-muted-foreground">
                                Połącz konto, a potem pobieraj biegi przyciskiem na ekranie Bieganie
                              </p>
                            </div>
                          </div>
                          <Button
                            variant="default"
                            size="sm"
                            className="bg-[#FC4C02] hover:bg-[#E34402] text-white"
                            onClick={() => window.location.href = '/api/strava/connect'}
                          >
                            <Activity className="mr-2 h-4 w-4" />
                            Połącz ze Strava
                          </Button>
                        </div>
                      </div>
                    )}
                  </div>

                  <div className="space-y-4 pt-4">
                    <h3 className="font-semibold">Ulubione Siłownie</h3>
                    <FormField
                      control={form.control}
                      name="favoriteGymIds"
                      render={() => (
                        <FormItem>
                          <div className="max-h-48 overflow-y-auto space-y-2 rounded-md border p-4">
                            {isLoading && <p>Ładowanie siłowni...</p>}
                            {allGyms?.map((gym) => (
                              <FormField
                                key={gym.id}
                                control={form.control}
                                name="favoriteGymIds"
                                render={({ field }) => {
                                  return (
                                    <FormItem
                                      key={gym.id}
                                      className="flex flex-row items-start space-x-3 space-y-0"
                                    >
                                      <FormControl>
                                        <Checkbox
                                          checked={field.value?.includes(gym.id)}
                                          onCheckedChange={(checked) => {
                                            return checked
                                              ? field.onChange([...(field.value || []), gym.id])
                                              : field.onChange(
                                                field.value?.filter(
                                                  (value) => value !== gym.id
                                                )
                                              )
                                          }}
                                        />
                                      </FormControl>
                                      <FormLabel className="font-normal">
                                        {gym.name}
                                      </FormLabel>
                                    </FormItem>
                                  )
                                }}
                              />
                            ))}
                            {!isLoading && allGyms?.length === 0 && <p className="text-sm text-muted-foreground">Brak siłowni do wyboru.</p>}
                          </div>
                          <FormMessage />
                        </FormItem>
                      )}
                    />
                  </div>

                  <div className="space-y-2">
                    <FormLabel>Motyw</FormLabel>
                    <ThemeToggle />
                  </div>

                  <div className="space-y-4 pt-4">
                    <h3 className="font-medium">Ustawienia Powiadomień</h3>
                    <div className="flex items-center justify-between rounded-md border p-4">
                      <div>
                        <FormLabel htmlFor="workout-reminders">Przypomnienia o treningu</FormLabel>
                        <p className="text-sm text-muted-foreground">Otrzymuj powiadomienia przed zaplanowanymi treningami.</p>
                      </div>
                      <Switch id="workout-reminders" defaultChecked />
                    </div>
                    <div className="flex items-center justify-between rounded-md border p-4">
                      <div>
                        <FormLabel htmlFor="weekly-summary">Tygodniowe podsumowanie</FormLabel>
                        <p className="text-sm text-muted-foreground">Otrzymuj podsumowanie swoich postępów co tydzień.</p>
                      </div>
                      <Switch id="weekly-summary" />
                    </div>
                  </div>

                  <div className="flex justify-end pt-4">
                    <Button type="submit" disabled={form.formState.isSubmitting || isLoading}>
                      {form.formState.isSubmitting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                      Zapisz Zmiany
                    </Button>
                  </div>
                </CardContent>
              </Card>
            </form>
          </Form>
        </div>
      </div>
    </div>
  );
}

