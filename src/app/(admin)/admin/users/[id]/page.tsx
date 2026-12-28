'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter } from 'next/navigation';
import { ArrowLeft, Edit, Loader2, UserCheck } from 'lucide-react';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { RecordSheet } from '@/components/admin/resource/RecordSheet';
import { UserHealthCard } from '@/components/admin/users/UserHealthCard';
import { UserProfileDetails } from '@/components/admin/users/UserProfileDetails';
import { UserRecords } from '@/components/admin/users/UserRecords';
import { useToast } from '@/hooks/use-toast';
import { adminFetch, useAdminRecord, useAdminSchema } from '@/lib/admin/client';
import { ADMIN_GROUPS, ADMIN_RESOURCES, optionLabel } from '@/lib/admin/resources';
import { resolveStoredImageUrl } from '@/lib/upload';

/** Everything the app stores about one user: the account and their records in every collection. */
export default function AdminUserPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { toast } = useToast();
  const { data, error, mutate } = useAdminRecord('users', id, true);
  const { fields, error: schemaError } = useAdminSchema('users');
  const [editing, setEditing] = useState(false);
  const [activating, setActivating] = useState(false);

  const back = (
    <Link href="/admin/users" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:underline">
      <ArrowLeft className="h-4 w-4" /> Wszyscy użytkownicy
    </Link>
  );

  const failure = error ?? schemaError;
  if (failure && !data) {
    return (
      <div className="container mx-auto space-y-4 p-4 md:p-8">
        {back}
        <p className="text-destructive">
          {failure.status === 404 ? 'Nie znaleziono użytkownika. Konto mogło zostać usunięte.' : failure.message}
        </p>
      </div>
    );
  }
  if (!data || !fields) {
    return (
      <div className="container mx-auto space-y-4 p-4 md:p-8">
        {back}
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-96 w-full" />
      </div>
    );
  }

  const user = data.data;

  // A collection may point at a user through several fields (trainer and athlete of one
  // conversation), so its records are asked for once, matching any of them.
  const fieldsByResource = new Map<string, string[]>();
  for (const { resource, field } of data.relations ?? []) {
    fieldsByResource.set(resource, [...(fieldsByResource.get(resource) ?? []), field]);
  }
  const groups = ADMIN_GROUPS.map((group) => ({
    ...group,
    resources: ADMIN_RESOURCES.filter((resource) => resource.group === group.key && fieldsByResource.has(resource.key)),
  })).filter((group) => group.resources.length > 0 || group.key === 'system');

  const filterFor = (resourceKey: string) => {
    const clauses = fieldsByResource.get(resourceKey)!.map((field) => ({ [field]: id }));
    return clauses.length === 1 ? clauses[0] : { $or: clauses };
  };

  const activate = async () => {
    setActivating(true);
    try {
      const result = await adminFetch<{ welcomeEmailSent: boolean }>(`/api/admin/users/${id}/activate`, { method: 'POST' });
      toast({
        title: 'Konto aktywowane',
        description: result.welcomeEmailSent ? 'Wysłano e-mail powitalny.' : 'E-maila powitalnego nie udało się wysłać.',
      });
      void mutate();
    } catch (failed) {
      toast({
        title: 'Błąd',
        description: failed instanceof Error ? failed.message : 'Nie udało się aktywować konta.',
        variant: 'destructive',
      });
    } finally {
      setActivating(false);
    }
  };

  return (
    <div className="container mx-auto space-y-6 p-4 md:p-8">
      {back}

      <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
        <div className="flex min-w-0 items-center gap-4">
          <Avatar className="h-16 w-16">
            {user.avatarUrl && <AvatarImage src={resolveStoredImageUrl(user.avatarUrl)} alt="" />}
            <AvatarFallback>{(user.name || 'U').slice(0, 2).toUpperCase()}</AvatarFallback>
          </Avatar>
          <div className="min-w-0 space-y-1">
            <h1 className="break-words font-headline text-3xl font-bold">{user.name || user.email}</h1>
            <p className="break-all text-muted-foreground">{user.email}</p>
            <div className="flex flex-wrap items-center gap-2">
              <Badge>{optionLabel(undefined, 'role', user.role)}</Badge>
              {user.isGuest && <Badge variant="secondary">Gość</Badge>}
              {user.emailVerified === false && (
                <Badge variant="outline" className="border-amber-600 text-amber-600">Nieaktywne</Badge>
              )}
              <span className="break-all font-mono text-xs text-muted-foreground">{user.id}</span>
            </div>
          </div>
        </div>
        <div className="flex shrink-0 flex-wrap gap-2">
          {user.emailVerified === false && (
            <Button variant="secondary" onClick={activate} disabled={activating}>
              {activating ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : <UserCheck className="mr-2 h-4 w-4" />}
              Aktywuj konto
            </Button>
          )}
          <Button variant="outline" onClick={() => setEditing(true)}>
            <Edit className="mr-2 h-4 w-4" /> Edytuj
          </Button>
        </div>
      </div>

      <Tabs defaultValue="profile">
        <TabsList className="h-auto flex-wrap justify-start">
          <TabsTrigger value="profile">Profil</TabsTrigger>
          {groups.map((group) => (
            <TabsTrigger key={group.key} value={group.key}>{group.label}</TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="profile" className="mt-4 space-y-4">
          <UserProfileDetails user={user} fields={fields} />
          <UserHealthCard userId={id} />
        </TabsContent>

        {groups.map((group) => (
          <TabsContent key={group.key} value={group.key} className="mt-4 space-y-4">
            {group.resources.map((resource) => (
              <UserRecords
                key={resource.key}
                resourceKey={resource.key}
                filter={filterFor(resource.key)}
                label={resource.key === 'users' ? 'Podopieczni' : undefined}
                onDeleted={() => void mutate()}
              />
            ))}
            {group.key === 'system' && (
              <UserRecords
                resourceKey="auditLogs"
                label="Zmiany w panelu: na tym koncie i przez nie wykonane"
                filter={{ $or: [{ resource: 'users', recordId: id }, { adminId: id }] }}
              />
            )}
          </TabsContent>
        ))}
      </Tabs>

      <RecordSheet
        resourceKey="users"
        recordId={id}
        open={editing}
        onOpenChange={setEditing}
        onSaved={() => void mutate()}
        onDeleted={() => router.replace('/admin/users')}
      />
    </div>
  );
}
