'use client';

import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useSWRConfig } from 'swr';
import { Camera } from 'lucide-react';
import { useUser, useCollection } from '@/lib/db-hooks';
import { useUserProfile } from '@/contexts/UserProfileContext';
import { useFriends, type SocialUserSummary } from '@/lib/friends';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { NicknameSetup } from '@/components/social/NicknameSetup';
import { FriendsFeed } from '@/components/social/FriendsFeed';
import { DiscoverGrid } from '@/components/social/DiscoverGrid';
import { PeopleTab } from '@/components/social/PeopleTab';
import { CreatePostDialog } from '@/components/social/CreatePostDialog';
import { SocialAvatar } from '@/components/social/SocialAvatar';
import { AdSlot } from '@/components/ads/AdSlot';
import { pluralForm, t } from '@/i18n';
import { photos, PHOTO_FOCUS } from '@/lib/photos';

const SOCIAL_TABS = ['feed', 'discover', 'people'] as const;
type SocialTab = (typeof SOCIAL_TABS)[number];
const DEFAULT_TAB: SocialTab = 'feed';

/** Tab ids from before the redesign, still found in bookmarks and push links. */
const LEGACY_TABS: Record<string, SocialTab> = { wall: 'discover', friends: 'feed', nearby: 'people' };

function isSocialTab(value: string | null): value is SocialTab {
  return SOCIAL_TABS.includes(value as SocialTab);
}

interface SocialProfile {
  id: string;
  userId: string;
  nickname: string;
  avatarUrl?: string;
  bio?: string;
  createdAt: Date;
  updatedAt: Date;
}

export default function AthleteSocialPage() {
  const { user, isUserLoading } = useUser();
  const { userProfile } = useUserProfile();
  const { mutate } = useSWRConfig();
  const [hasProfile, setHasProfile] = useState<boolean | null>(null);
  const [createOpen, setCreateOpen] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const tabParam = searchParams.get('tab');
  const legacyTab = tabParam ? LEGACY_TABS[tabParam] : undefined;
  const activeTab: SocialTab = isSocialTab(tabParam) ? tabParam : legacyTab ?? DEFAULT_TAB;
  const navigate = useNavigate();
  const openProfile = (userId: string) => navigate(`/athlete/social/profile/${userId}`);

  const { data: friendsData } = useFriends(Boolean(user?.uid));
  const incomingCount = friendsData?.incoming.length ?? 0;
  const friendsCount = friendsData?.friends.length ?? 0;

  const setActiveTab = (tab: string) => {
    if (!isSocialTab(tab)) return;
    setSearchParams(tab === DEFAULT_TAB ? {} : { tab }, { replace: true });
  };

  useEffect(() => {
    if (legacyTab) setSearchParams(legacyTab === DEFAULT_TAB ? {} : { tab: legacyTab }, { replace: true });
  }, [legacyTab, setSearchParams]);

  // Fetch user's social profile
  const { data: profiles, isLoading: isProfileLoading, refetch } = useCollection<SocialProfile>(
    user?.uid ? 'socialProfiles' : null,
    user?.uid ? { userId: user.uid } : undefined
  );

  useEffect(() => {
    if (!isProfileLoading && profiles !== null) {
      setHasProfile(profiles.length > 0);
    }
  }, [profiles, isProfileLoading]);

  const handleProfileCreated = () => {
    setHasProfile(true);
    refetch();
  };

  if (isUserLoading || isProfileLoading || hasProfile === null) {
    return (
      <div className="page space-y-4">
        <Skeleton className="h-[4.25rem] w-full rounded-2xl" />
        <Skeleton className="h-12 w-full rounded-2xl" />
        <div className="flex gap-3 pt-1">
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-14 w-14 shrink-0 rounded-full" />
          ))}
        </div>
        <Skeleton className="h-24 w-full rounded-2xl" />
        <Skeleton className="h-40 w-full rounded-2xl" />
      </div>
    );
  }

  if (!hasProfile) {
    return (
      <div className="page">
        <NicknameSetup onComplete={handleProfileCreated} />
      </div>
    );
  }

  const myProfile = profiles?.[0];
  const meSummary: SocialUserSummary = {
    userId: user?.uid ?? '',
    displayName: userProfile?.name || user?.name || t('Zawodnik'),
    nickname: myProfile?.nickname,
    avatarUrl: myProfile?.avatarUrl ?? userProfile?.avatarUrl,
  };

  const handlePostCreated = () => {
    void mutate(key => typeof key === 'string' && key.startsWith('/api/db/socialPosts'));
    setActiveTab('discover');
  };

  return (
    <div className="page space-y-4">
      {/* Crew cover: who you are here, how big your crew is, and the one action — post a photo. */}
      <section className="on-photo relative isolate -mx-4 -mt-2 overflow-hidden bg-neutral-900">
        <img
          src={photos.crewSunset}
          alt=""
          aria-hidden
          className="absolute inset-0 -z-10 h-full w-full object-cover"
          style={{ objectPosition: PHOTO_FOCUS[photos.crewSunset] }}
        />
        <span aria-hidden className="photo-scrim absolute inset-0 -z-10" />
        <div className="flex min-h-[18rem] flex-col justify-end px-5 pb-5 pt-16">
          <button
            type="button"
            onClick={() => user?.uid && openProfile(user.uid)}
            className="press-card flex min-w-0 items-end gap-3 text-left transition-opacity active:opacity-75"
            aria-label={t('Zobacz profil {name}', { name: myProfile?.nickname ? `@${myProfile.nickname}` : meSummary.displayName })}
          >
            <SocialAvatar user={meSummary} className="h-14 w-14 shrink-0 ring-2 ring-white/80" />
            <span className="min-w-0 pb-0.5">
              <span className="eyebrow block">{t('Ekipa')}</span>
              <span className="font-poster mt-1 block truncate text-[2.5rem] normal-case">
                {myProfile?.nickname ? `@${myProfile.nickname}` : meSummary.displayName}
              </span>
            </span>
          </button>

          <div className="mt-4 flex items-center justify-between gap-3 border-t border-white/25 pt-3">
            <button type="button" onClick={() => setActiveTab('people')} className="flex items-baseline gap-4 text-left active:opacity-75">
              <span className="flex items-baseline gap-1.5">
                <span className="num text-[2rem]">{friendsCount}</span>
                <span className="eyebrow">{pluralForm(friendsCount, 'znajomy', 'znajomych', 'znajomych')}</span>
              </span>
              {incomingCount > 0 && (
                <span className="flex items-baseline gap-1.5">
                  <span className="num text-[2rem] text-primary">{incomingCount}</span>
                  <span className="eyebrow">{pluralForm(incomingCount, 'zaproszenie', 'zaproszenia', 'zaproszeń')}</span>
                </span>
              )}
            </button>
            {user && (
              <Button onClick={() => setCreateOpen(true)} className="h-11 shrink-0 gap-1.5 px-4">
                <Camera className="h-4 w-4" />
                {t('Zdjęcie')}
              </Button>
            )}
          </div>
        </div>
      </section>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList data-tour="social-tabs" className="grid h-12 w-full grid-cols-3">
          <TabsTrigger value="feed" className="gap-1.5">
            <span className="truncate">{t('Znajomi')}</span>
          </TabsTrigger>
          <TabsTrigger value="discover" className="gap-1.5">
            <span className="truncate">{t('Odkrywaj')}</span>
          </TabsTrigger>
          <TabsTrigger value="people" className="gap-1.5">
            <span className="truncate">{t('Ludzie')}</span>
            {incomingCount > 0 && (
              <span
                className="grid h-[18px] min-w-[18px] shrink-0 place-items-center rounded-sm bg-primary px-1 text-[10px] font-bold tabular-nums tracking-normal text-primary-foreground"
                aria-label={t('Nowe zaproszenia: {count}', { count: incomingCount })}
              >
                {incomingCount}
              </span>
            )}
          </TabsTrigger>
        </TabsList>

        <AdSlot placement="social" className="mt-3" />

        <TabsContent value="feed" className="mt-5">
          <FriendsFeed
            meSummary={meSummary}
            onProfileClick={openProfile}
            onOpenPeople={() => setActiveTab('people')}
            onCreatePost={user ? () => setCreateOpen(true) : undefined}
          />
        </TabsContent>
        <TabsContent value="discover" className="mt-5">
          <DiscoverGrid onProfileClick={openProfile} onCreatePost={user ? () => setCreateOpen(true) : undefined} />
        </TabsContent>
        <TabsContent value="people" className="mt-5">
          <PeopleTab onProfileClick={openProfile} />
        </TabsContent>
      </Tabs>

      <CreatePostDialog
        open={createOpen}
        onOpenChange={setCreateOpen}
        authorNickname={myProfile?.nickname}
        onSuccess={handlePostCreated}
      />
    </div>
  );
}
