'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '@/components/ui/card';
import { useCollection, useUser, useDoc, useUpdateDoc, useDeleteDoc } from '@/lib/db-hooks';
import { Badge } from '@/components/ui/badge';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';

import { Button } from '@/components/ui/button';
import { ChevronDown, ChevronRight, Edit, Loader2, Trash2, UserCheck } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
  DialogClose,
} from '@/components/ui/dialog';
import {
  Form,
  FormControl,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from '@/components/ui/form';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { useToast } from '@/hooks/use-toast';
import { Skeleton } from '@/components/ui/skeleton';
import { AddAthleteDialog } from '@/components/admin/users/AddAthleteDialog';

interface UserProfile {
  id: string;
  name: string;
  email: string;
  role: 'athlete' | 'trainer' | 'admin';
  avatarUrl?: string;
  location?: string;
  socialLinks?: {
    instagram?: string;
    facebook?: string;
    twitter?: string;
  };
  trainerId?: string;
  favoriteGymIds?: string[];
  /** `false` only for accounts that registered and never clicked the activation link. */
  emailVerified?: boolean;
}


const editUserSchema = z.object({
  name: z.string().min(1, 'Imię jest wymagane.'),
  email: z.string().email('Nieprawidłowy format adresu email.'),
  role: z.enum(['athlete', 'trainer', 'admin'], {
    error: 'Rola jest wymagana.',
  }),
});

type EditUserFormValues = z.infer<typeof editUserSchema>;

/** Konta gości (np. z podglądu aplikacji) mają adres kończący się na @guest.local. */
const GUEST_EMAIL_SUFFIX = '@guest.local';
const isGuestUser = (user: UserProfile) => user.email?.toLowerCase().endsWith(GUEST_EMAIL_SUFFIX) ?? false;

export default function AdminUsersPage() {
  const { user: currentUser, isUserLoading } = useUser();
  const { toast } = useToast();
  const [isEditDialogOpen, setEditDialogOpen] = useState(false);
  const [isDeleteDialogOpen, setDeleteDialogOpen] = useState(false);
  const [selectedUser, setSelectedUser] = useState<UserProfile | null>(null);
  const [activatingUserId, setActivatingUserId] = useState<string | null>(null);
  const [guestsExpanded, setGuestsExpanded] = useState(false);

  // Fetch current user profile
  const { data: currentUserProfile, isLoading: isCurrentUserProfileLoading } = useDoc<UserProfile>(
    'users',
    currentUser?.uid || null
  );

  // Fetch all users if current user is admin
  const { data: users, isLoading: usersLoading, refetch } = useCollection<UserProfile>(
    currentUserProfile?.role === 'admin' ? 'users' : null
  );

  const { updateDoc, isLoading: isUpdating } = useUpdateDoc();
  const { deleteDoc, isLoading: isDeleting } = useDeleteDoc();



  const form = useForm<EditUserFormValues>({
    resolver: zodResolver(editUserSchema),
  });

  const handleEditClick = (user: UserProfile) => {
    setSelectedUser(user);
    form.reset({
      name: user.name,
      email: user.email,
      role: user.role,
    });
    setEditDialogOpen(true);
  };

  const handleUpdateUser = async (data: EditUserFormValues) => {
    if (!selectedUser) return;

    try {
      await updateDoc('users', selectedUser.id, data);
      toast({
        title: 'Sukces!',
        description: `Dane użytkownika ${data.name} zostały zaktualizowane.`,
      });
      setEditDialogOpen(false);
      setSelectedUser(null);
      refetch(); // Refresh the users list
    } catch (error) {
      toast({
        title: 'Błąd',
        description: 'Nie udało się zaktualizować użytkownika.',
        variant: 'destructive',
      });
    }
  };

  const handleActivateUser = async (user: UserProfile) => {
    setActivatingUserId(user.id);
    try {
      const response = await fetch(`/api/admin/users/${user.id}/activate`, { method: 'POST' });
      const data = await response.json().catch(() => ({}));
      if (!response.ok) throw new Error(data.error || 'Nie udało się aktywować konta.');
      toast({
        title: 'Konto aktywowane',
        description: data.welcomeEmailSent
          ? `Konto ${user.name} zostało aktywowane. Wysłano e-mail powitalny.`
          : `Konto ${user.name} zostało aktywowane, ale e-maila powitalnego nie udało się wysłać.`,
      });
      refetch();
    } catch (error) {
      toast({
        title: 'Błąd',
        description: error instanceof Error ? error.message : 'Nie udało się aktywować konta.',
        variant: 'destructive',
      });
    } finally {
      setActivatingUserId(null);
    }
  };

  const handleDeleteClick = (user: UserProfile) => {
    setSelectedUser(user);
    setDeleteDialogOpen(true);
  };

  const handleDeleteUser = async () => {
    if (!selectedUser) return;

    try {
      await deleteDoc('users', selectedUser.id);
      toast({
        title: 'Sukces!',
        description: `Użytkownik ${selectedUser.name} został usunięty.`,
      });
      setDeleteDialogOpen(false);
      setSelectedUser(null);
      refetch(); // Refresh the users list
    } catch (error) {
      toast({
        title: 'Błąd',
        description: 'Nie udało się usunąć użytkownika.',
        variant: 'destructive',
      });
    }
  };

  const getInitials = (name: string | null | undefined) => {
    if (!name) return 'U';
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase();
  };

  const getRoleVariant = (role: string): 'destructive' | 'secondary' | 'default' => {
    switch (role) {
      case 'admin':
        return 'destructive';
      case 'trainer':
        return 'secondary';
      default:
        return 'default';
    }
  };

  const getRoleLabel = (role: string) => {
    switch (role) {
      case 'admin':
        return 'Administrator';
      case 'trainer':
        return 'Trener';
      case 'athlete':
        return 'Sportowiec';
      default:
        return role;
    }
  };

  const regularUsers = (users ?? []).filter(user => !isGuestUser(user));
  const guestUsers = (users ?? []).filter(isGuestUser);

  const renderUserRow = (user: UserProfile, nested = false) => (
                  <TableRow key={user.id} className={nested ? 'bg-muted/30' : undefined}>
                    <TableCell className={nested ? 'pl-10' : undefined}>
                      <div className="flex items-center gap-3">
                        <Avatar>
                          {user.avatarUrl && <AvatarImage src={user.avatarUrl} alt={user.name} />}
                          <AvatarFallback>{getInitials(user.name)}</AvatarFallback>
                        </Avatar>
                        <Link href={`/admin/users/${user.id}`} className="font-medium underline-offset-2 hover:underline">
                          {user.name}
                        </Link>
                      </div>
                    </TableCell>
                    <TableCell className="font-mono text-xs text-muted-foreground">{user.id}</TableCell>
                    <TableCell>
                      <div className="flex flex-col items-start gap-1">
                        <span>{user.email}</span>
                        {user.emailVerified === false && (
                          <Badge variant="outline" className="text-amber-600 border-amber-600">Nieaktywne</Badge>
                        )}
                      </div>
                    </TableCell>
                    <TableCell>
                      <Badge variant={getRoleVariant(user.role)}>
                        {getRoleLabel(user.role)}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-right">
                      <div className="flex flex-wrap justify-end gap-2">
                        {user.emailVerified === false && (
                          <Button
                            variant="secondary"
                            size="sm"
                            onClick={() => handleActivateUser(user)}
                            disabled={activatingUserId === user.id}
                          >
                            {activatingUserId === user.id
                              ? <Loader2 className="mr-2 h-3 w-3 animate-spin" />
                              : <UserCheck className="mr-2 h-3 w-3" />}
                            Aktywuj konto
                          </Button>
                        )}
                        <Button asChild variant="outline" size="sm">
                          <Link href={`/admin/users/${user.id}`}>Szczegóły</Link>
                        </Button>
                        <Button variant="outline" size="sm" onClick={() => handleEditClick(user)}>
                          <Edit className="mr-2 h-3 w-3" />
                          Edytuj
                        </Button>
                        <Button
                          variant="destructive"
                          size="sm"
                          onClick={() => handleDeleteClick(user)}
                          disabled={user.id === currentUser?.uid}
                        >
                          <Trash2 className="mr-2 h-3 w-3" />
                          Usuń
                        </Button>
                      </div>
                    </TableCell>
                  </TableRow>
  );

  const pageIsLoading = isUserLoading || isCurrentUserProfileLoading || (currentUserProfile?.role === 'admin' && usersLoading);

  return (
    <div className="container mx-auto p-4 md:p-8">
      <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
        <h1 className="font-headline text-3xl font-bold">Zarządzanie Użytkownikami</h1>
        {currentUserProfile?.role === 'admin' && (
          <AddAthleteDialog trainers={regularUsers.filter(user => user.role === 'trainer')} onCreated={refetch} />
        )}
      </div>
      <Card>
        <CardHeader>
          <CardTitle>Wszyscy Użytkownicy</CardTitle>
          <CardDescription>
            Lista wszystkich użytkowników zarejestrowanych w systemie.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Użytkownik</TableHead>
                <TableHead>ID</TableHead>
                <TableHead>Email</TableHead>
                <TableHead>Rola</TableHead>
                <TableHead className="text-right">Akcje</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {pageIsLoading ? (
                Array.from({ length: 5 }).map((_, i) => (
                  <TableRow key={i}>
                    <TableCell><Skeleton className="h-10 w-48" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-24" /></TableCell>
                    <TableCell><Skeleton className="h-5 w-40" /></TableCell>
                    <TableCell><Skeleton className="h-6 w-20" /></TableCell>
                    <TableCell className="text-right"><Skeleton className="h-9 w-24 ml-auto" /></TableCell>
                  </TableRow>
                ))
              ) : users && users.length > 0 && currentUserProfile?.role === 'admin' ? (
                <>
                  {regularUsers.map(user => renderUserRow(user))}
                  {guestUsers.length > 0 && (
                    <TableRow
                      className="cursor-pointer hover:bg-muted/50"
                      onClick={() => setGuestsExpanded(open => !open)}
                      aria-expanded={guestsExpanded}
                    >
                      <TableCell colSpan={5}>
                        <div className="flex items-center gap-3">
                          {guestsExpanded
                            ? <ChevronDown className="h-4 w-4 text-muted-foreground" />
                            : <ChevronRight className="h-4 w-4 text-muted-foreground" />}
                          <span className="font-medium">Konta gości ({GUEST_EMAIL_SUFFIX})</span>
                          <Badge variant="secondary">{guestUsers.length}</Badge>
                        </div>
                      </TableCell>
                    </TableRow>
                  )}
                  {guestsExpanded && guestUsers.map(user => renderUserRow(user, true))}
                </>
                ) : (
                <TableRow>
                  <TableCell colSpan={5} className="py-12 text-center text-muted-foreground">
                    {currentUserProfile?.role !== 'admin'
                      ? 'Brak uprawnień do wyświetlania użytkowników.'
                      : 'Brak użytkowników w systemie.'}
                  </TableCell>
                </TableRow>
              )}
            </TableBody>
          </Table>
        </CardContent>
      </Card>

      <Dialog open={isEditDialogOpen} onOpenChange={setEditDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edytuj Użytkownika</DialogTitle>
            <DialogDescription>
              Zaktualizuj dane dla {selectedUser?.name}.
            </DialogDescription>
          </DialogHeader>
          <Form {...form}>
            <form onSubmit={form.handleSubmit(handleUpdateUser)} className="space-y-4">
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
                    <FormLabel>Email</FormLabel>
                    <FormControl>
                      <Input type="email" {...field} />
                    </FormControl>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <FormField
                control={form.control}
                name="role"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Rola</FormLabel>
                    <Select onValueChange={field.onChange} defaultValue={field.value}>
                      <FormControl>
                        <SelectTrigger>
                          <SelectValue placeholder="Wybierz rolę" />
                        </SelectTrigger>
                      </FormControl>
                      <SelectContent>
                        <SelectItem value="athlete">Sportowiec</SelectItem>
                        <SelectItem value="trainer">Trener</SelectItem>
                        <SelectItem value="admin">Administrator</SelectItem>
                      </SelectContent>
                    </Select>
                    <FormMessage />
                  </FormItem>
                )}
              />
              <DialogFooter>
                <DialogClose asChild>
                  <Button type="button" variant="secondary" disabled={isUpdating}>
                    Anuluj
                  </Button>
                </DialogClose>
                <Button type="submit" disabled={isUpdating}>
                  {isUpdating && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                  Zapisz Zmiany
                </Button>
              </DialogFooter>
            </form>
          </Form>
        </DialogContent>
      </Dialog>

      <Dialog open={isDeleteDialogOpen} onOpenChange={setDeleteDialogOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Usuń Użytkownika</DialogTitle>
            <DialogDescription>
              Czy na pewno chcesz usunąć użytkownika <strong>{selectedUser?.name}</strong>?
              Wszystkie powiązane z nim dane (treningi, posiłki, wiadomości, biegi i pozostałe) zostaną trwale usunięte.
              Ta operacja jest nieodwracalna.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="secondary" disabled={isDeleting}>
                Anuluj
              </Button>
            </DialogClose>
            <Button
              type="button"
              variant="destructive"
              onClick={handleDeleteUser}
              disabled={isDeleting}
            >
              {isDeleting && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
              Usuń
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
