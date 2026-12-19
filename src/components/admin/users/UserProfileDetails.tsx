'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { formatDate } from '@/components/admin/resource/cells';
import { getPath, useLookupValues, type AdminRecord } from '@/lib/admin/client';
import { fieldLabel, getAdminResource, optionLabel, relationOf, type FieldMeta, type RelationConfig } from '@/lib/admin/resources';

const resource = getAdminResource('users')!;

/** Sections of the account data. Fields named nowhere here land in „Pozostałe”, so a new one is never missed. */
const SECTIONS: { title: string; fields: string[] }[] = [
  {
    title: 'Konto',
    fields: [
      'name', 'email', 'pendingEmail', 'pendingEmailSentAt', 'role', 'isGuest', 'guestDeviceId', 'googleId',
      'emailVerified', 'emailVerifiedAt', 'createdAt', 'updatedAt', 'termsAcceptedAt', 'termsVersion',
    ],
  },
  {
    title: 'Dane osobowe',
    fields: ['gender', 'dateOfBirth', 'height', 'weight', 'location', 'socialLinks.instagram', 'socialLinks.facebook', 'socialLinks.twitter'],
  },
  {
    title: 'Trening',
    fields: ['trainingLevel', 'onboardingCompleted', 'trainerId', 'assignedDietPlanId', 'favoriteGymIds', 'favoriteExerciseIds', 'stravaAthleteId'],
  },
];

/** Shown in the page header, or never sent by the server. */
const SKIPPED = new Set(['password', 'avatarUrl']);

const UNITS: Record<string, string> = { height: 'cm', weight: 'kg' };

const empty = <span className="text-muted-foreground">—</span>;

function ageFrom(value: unknown): number | null {
  const born = new Date(value as string);
  if (Number.isNaN(born.getTime())) return null;
  const now = new Date();
  const hadBirthday =
    now.getMonth() > born.getMonth() || (now.getMonth() === born.getMonth() && now.getDate() >= born.getDate());
  return now.getFullYear() - born.getFullYear() - (hadBirthday ? 0 : 1);
}

function RelationValue({ relation, values }: { relation: RelationConfig; values: string[] }) {
  const { items } = useLookupValues(relation.resource, values, relation.valueField);
  const byValue = new Map(items.map((item) => [item.value, item]));
  return (
    <span className="flex flex-wrap gap-x-3 gap-y-1">
      {values.map((value) => {
        const item = byValue.get(value);
        if (!item) return <span key={value} className="break-all font-mono text-xs text-muted-foreground">{value}</span>;
        const href = relation.resource === 'users' ? `/admin/users/${item.id}` : `/admin/data/${relation.resource}?record=${item.id}`;
        return (
          <Link key={value} href={href} className="underline underline-offset-2">
            {item.label}
          </Link>
        );
      })}
    </span>
  );
}

function FieldValue({ field, value }: { field: FieldMeta; value: unknown }): ReactNode {
  // Absent means "on" (see the User model).
  if (field.path === 'emailProductUpdates' && typeof value !== 'boolean') return 'Tak (domyślnie)';
  if (value === undefined || value === null || value === '') return empty;
  const relation = relationOf(resource, field.path);
  if (Array.isArray(value) && value.length === 0) return empty;
  if (relation) return <RelationValue relation={relation} values={(Array.isArray(value) ? value : [value]).map(String)} />;
  if (typeof value === 'boolean') return value ? 'Tak' : 'Nie';
  if (field.path === 'dateOfBirth') {
    const age = ageFrom(value);
    return `${new Date(value as string).toLocaleDateString('pl-PL')}${age === null ? '' : ` (wiek: ${age})`}`;
  }
  if (field.kind === 'date') return formatDate(value);
  if (Array.isArray(value) && value.every((entry) => typeof entry !== 'object')) {
    return (
      <span className="flex flex-wrap gap-1">
        {value.map((entry) => (
          <Badge key={String(entry)} variant="secondary" className="font-normal">{optionLabel(resource, field.path, String(entry))}</Badge>
        ))}
      </span>
    );
  }
  if (typeof value === 'object') {
    return (
      <pre className="max-h-80 overflow-auto whitespace-pre-wrap break-words rounded-md border bg-muted/40 p-2 font-mono text-xs">
        {JSON.stringify(value, null, 2)}
      </pre>
    );
  }
  if (field.enum) return optionLabel(resource, field.path, String(value));
  return `${value}${UNITS[field.path] ? ` ${UNITS[field.path]}` : ''}`;
}

/** Everything stored on the account itself, field by field; empty fields are shown as „—”. */
export function UserProfileDetails({ user, fields }: { user: AdminRecord; fields: FieldMeta[] }) {
  const byPath = new Map(fields.map((field) => [field.path, field]));
  const placed = new Set(SECTIONS.flatMap((section) => section.fields));
  const sections = [
    ...SECTIONS.map(({ title, fields: paths }) => ({
      title,
      fields: paths.map((path) => byPath.get(path)).filter((field): field is FieldMeta => Boolean(field)),
    })),
    { title: 'Pozostałe', fields: fields.filter((field) => !placed.has(field.path) && !SKIPPED.has(field.path)) },
  ];

  return (
    <div className="grid gap-4 lg:grid-cols-2">
      {sections.map((section) => (
        <Card key={section.title}>
          <CardHeader className="pb-3">
            <CardTitle className="text-lg">{section.title}</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="divide-y text-sm">
              {section.fields.map((field) => (
                <div key={field.path} className="grid gap-1 py-2 sm:grid-cols-[12rem_minmax(0,1fr)] sm:gap-4">
                  <dt className="text-muted-foreground">{fieldLabel(resource, field.path)}</dt>
                  <dd className="min-w-0 break-words">
                    <FieldValue field={field} value={getPath(user, field.path)} />
                  </dd>
                </div>
              ))}
            </dl>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
