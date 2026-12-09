'use client';

import { useState, useEffect } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { useSWRConfig } from 'swr';
import { Camera, Images, Newspaper, Users } from 'lucide-react';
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
import { plural, t } from '@/i18n';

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
    <div className="page space-y-3">
      {/* Compact crew identity bar */}
      <div className="flex items-center justify-between gap-3 rounded-2xl border border-border/50 bg-card p-2.5 pl-3">
        <button
          type="button"
          onClick={() => user?.uid && openProfile(user.uid)}
          className="flex min-w-0 flex-1 items-center gap-3 text-left transition-opacity active:opacity-75"
          aria-label={t('Zobacz profil {name}', { name: myProfile?.nickname ? `@${myProfile.nickname}` : meSummary.displayName })}
        >
          <SocialAvatar user={meSummary} className="h-11 w-11 shrink-0 ring-2 ring-social/30" />
          <div className="min-w-0">
            <p className="truncate text-sm font-bold leading-tight">
              {myProfile?.nickname ? `@${myProfile.nickname}` : meSummary.displayName}
            </p>
            <p className="mt-0.5 truncate text-xs text-muted-foreground">
              {plural(friendsCount, 'znajomy', 'znajomych', 'znajomych')}
              {incomingCount > 0 ? ` · ${plural(incomingCount, 'zaproszenie', 'zaproszenia', 'zaproszeń')}` : ''}
            </p>
          </div>
        </button>

        {user && (
          <Button
            size="sm"
            onClick={() => setCreateOpen(true)}
            className="h-10 shrink-0 gap-1.5 rounded-full px-3.5 text-xs font-semibold"
          >
            <Camera className="h-4 w-4" />
            {t('Zdjęcie')}
          </Button>
        )}
      </div>

      <Tabs value={activeTab} onValueChange={setActiveTab}>
        <TabsList data-tour="social-tabs" className="grid h-12 w-full grid-cols-3 rounded-2xl bg-secondary/80 p-1">
          <TabsTrigger value="feed" className="gap-1.5 rounded-xl text-[13px] font-semibold">
            <Newspaper className="h-4 w-4 shrink-0" />
            <span className="truncate">{t('Znajomi')}</span>
          </TabsTrigger>
          <TabsTrigger value="discover" className="gap-1.5 rounded-xl text-[13px] font-semibold">
            <Images className="h-4 w-4 shrink-0" />
            <span className="truncate">{t('Odkrywaj')}</span>
          </TabsTrigger>
          <TabsTrigger value="people" className="gap-1.5 rounded-xl text-[13px] font-semibold">
            <Users className="h-4 w-4 shrink-0" />
            <span className="truncate">{t('Ludzie')}</span>
            {incomingCount > 0 && (
              <span
                className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-primary px-1 text-[11px] font-bold tabular-nums text-primary-foreground"
                aria-label={t('Nowe zaproszenia: {count}', { count: incomingCount })}
              >
                {incomingCount}
              </span>
            )}
          </TabsTrigger>
        </TabsList>

        <AdSlot placement="social" className="mt-3" />

        <TabsContent value="feed" className="mt-4">
          <FriendsFeed
            meSummary={meSummary}
            onProfileClick={openProfile}
            onOpenPeople={() => setActiveTab('people')}
            onCreatePost={user ? () => setCreateOpen(true) : undefined}
          />
        </TabsContent>
        <TabsContent value="discover" className="mt-4">
          <DiscoverGrid onProfileClick={openProfile} onCreatePost={user ? () => setCreateOpen(true) : undefined} />
        </TabsContent>
        <TabsContent value="people" className="mt-4">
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
