'use client';

import { useState, useEffect } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Check, X, Loader2, AtSign, Users } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from '@/components/ui/form';
import { useToast } from '@/hooks/use-toast';
import { useCreateDoc, useUser, useCollection } from '@/lib/db-hooks';
import { useUserProfile } from '@/contexts/UserProfileContext';
import { SocialAvatar } from './SocialAvatar';
import { t } from '@/i18n';

const nicknameSchema = z.object({
  nickname: z
    .string()
    .min(3, t('Nickname musi mieć co najmniej 3 znaki'))
    .max(20, t('Nickname może mieć maksymalnie 20 znaków'))
    .regex(/^[a-zA-Z0-9_]+$/, t('Nickname może zawierać tylko litery, cyfry i podkreślenia')),
  bio: z.string().max(160, t('Bio może mieć maksymalnie 160 znaków')).optional(),
});

type NicknameFormValues = z.infer<typeof nicknameSchema>;

interface NicknameSetupProps {
  onComplete: () => void;
}

export function NicknameSetup({ onComplete }: NicknameSetupProps) {
  const { toast } = useToast();
  const { user } = useUser();
  const { userProfile } = useUserProfile();
  const { createDoc, isLoading: isCreating } = useCreateDoc();
  const [nicknameToCheck, setNicknameToCheck] = useState<string>('');
  const [isAvailable, setIsAvailable] = useState<boolean | null>(null);
  const [isChecking, setIsChecking] = useState(false);

  const { data: existingProfiles, isLoading: isCheckingDb } = useCollection<any>(
    nicknameToCheck.length >= 3 ? 'socialProfiles' : null,
    nicknameToCheck.length >= 3 ? { nickname: nicknameToCheck } : undefined
  );

  useEffect(() => {
    if (nicknameToCheck.length >= 3 && !isCheckingDb && existingProfiles !== null) {
      setIsAvailable(existingProfiles.length === 0);
      setIsChecking(false);
    }
  }, [existingProfiles, isCheckingDb, nicknameToCheck]);

  const form = useForm<NicknameFormValues>({
    resolver: zodResolver(nicknameSchema),
    defaultValues: {
      nickname: '',
      bio: '',
    },
  });

  const watchedNickname = form.watch('nickname');
  const watchedBio = form.watch('bio');

  useEffect(() => {
    const timer = setTimeout(() => {
      if (watchedNickname.length >= 3 && /^[a-zA-Z0-9_]+$/.test(watchedNickname)) {
        setIsChecking(true);
        setNicknameToCheck(watchedNickname.toLowerCase());
      } else {
        setIsAvailable(null);
        setNicknameToCheck('');
      }
    }, 450);

    return () => clearTimeout(timer);
  }, [watchedNickname]);

  const onSubmit = async (data: NicknameFormValues) => {
    if (!user || !isAvailable) return;

    try {
      await createDoc('socialProfiles', {
        userId: user.uid,
        nickname: data.nickname.toLowerCase(),
        bio: data.bio || '',
      });

      toast({
        title: t('Sukces!'),
        description: t('Twój profil społecznościowy został utworzony.'),
      });

      onComplete();
    } catch (error) {
      console.error('Error creating social profile:', error);
      toast({
        title: t('Błąd'),
        description: t('Nie udało się utworzyć profilu. Spróbuj ponownie.'),
        variant: 'destructive',
      });
    }
  };

  const previewNick = watchedNickname.trim() ? `@${watchedNickname.toLowerCase()}` : `@${t('twoj_nickname')}`;

  return (
    <div className="stagger-rise space-y-5 pb-6 pt-2">
      <div className="rounded-2xl border border-border/50 bg-card p-5 text-center">
        <span className="mx-auto mb-3 grid h-14 w-14 place-items-center rounded-2xl bg-social/15 text-social">
          <Users className="h-7 w-7" />
        </span>
        <h2 className="font-headline text-2xl font-bold tracking-tight">{t('Dołącz do Ekipy')}</h2>
        <p className="mx-auto mt-1 max-w-xs text-sm text-muted-foreground">
          {t('Wybierz swój unikalny nickname, aby dołączyć do społeczności fitness.')}
        </p>

        {/* Live vanity preview */}
        <div className="mt-4 flex items-center gap-3 rounded-2xl border border-border/60 bg-secondary/45 p-3 text-left">
          <SocialAvatar
            user={{
              userId: user?.uid ?? '',
              displayName: user?.name || t('Zawodnik'),
              nickname: watchedNickname || undefined,
              avatarUrl: userProfile?.avatarUrl,
            }}
            className="h-12 w-12 shrink-0 ring-2 ring-social/30"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-foreground">{previewNick}</p>
            <p className="truncate text-xs text-muted-foreground">
              {watchedBio?.trim() || t('Tak inni zobaczą Twój profil w Ekipie')}
            </p>
          </div>
        </div>
      </div>

      <div className="rounded-2xl border border-border/50 bg-card p-5">
        <Form {...form}>
          <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-5">
            <FormField
              control={form.control}
              name="nickname"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Nickname')}</FormLabel>
                  <FormControl>
                    <div className="relative">
                      <AtSign className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                      <Input
                        placeholder={t('twoj_nickname')}
                        className="h-12 rounded-xl pl-10 pr-10"
                        autoCapitalize="none"
                        autoCorrect="off"
                        {...field}
                        onChange={(e) => {
                          field.onChange(e);
                          setIsAvailable(null);
                        }}
                      />
                      <div className="absolute right-3.5 top-1/2 -translate-y-1/2">
                        {isChecking || isCheckingDb ? (
                          <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
                        ) : isAvailable === true ? (
                          <Check className="h-4 w-4 text-volt" />
                        ) : isAvailable === false ? (
                          <X className="h-4 w-4 text-destructive" />
                        ) : null}
                      </div>
                    </div>
                  </FormControl>
                  {isAvailable === true && (
                    <p className="text-xs font-semibold text-volt">{t('Nickname jest dostępny!')}</p>
                  )}
                  {isAvailable === false && (
                    <p className="text-xs font-semibold text-destructive">{t('Ten nickname jest już zajęty.')}</p>
                  )}
                  <FormMessage />
                </FormItem>
              )}
            />

            <FormField
              control={form.control}
              name="bio"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>{t('Bio (opcjonalne)')}</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder={t('Napisz coś o sobie...')}
                      className="resize-none rounded-xl"
                      rows={3}
                      {...field}
                    />
                  </FormControl>
                  <div className="text-right text-xs tabular-nums text-muted-foreground">
                    {field.value?.length || 0}/160
                  </div>
                  <FormMessage />
                </FormItem>
              )}
            />

            <Button
              type="submit"
              className="h-12 w-full rounded-full text-sm font-semibold"
              disabled={!isAvailable || isCreating}
            >
              {isCreating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              {isCreating ? t('Tworzenie profilu...') : t('Kontynuuj')}
            </Button>
          </form>
        </Form>
      </div>
    </div>
  );
}
