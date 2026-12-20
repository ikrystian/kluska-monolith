'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { RecordSheet } from '@/components/admin/resource/RecordSheet';
import { Cell, RelationCell } from '@/components/admin/resource/cells';
import { resourceIcon } from '@/components/admin/resource/icons';
import { getPath, useAdminList, useAdminSchema } from '@/lib/admin/client';
import { fieldLabel, getAdminResource, relationOf } from '@/lib/admin/resources';

const PAGE_SIZE = 10;

interface UserRecordsProps {
  resourceKey: string;
  /** Selects the records of this user. */
  filter: Record<string, unknown>;
  label?: string;
  onDeleted?: () => void;
}

/** One collection narrowed to a single user; a row opens the full record. */
export function UserRecords({ resourceKey, filter, label, onDeleted }: UserRecordsProps) {
  const resource = getAdminResource(resourceKey)!;
  const router = useRouter();
  const [page, setPage] = useState(1);
  const [recordId, setRecordId] = useState<string | null>(null);
  const { fields } = useAdminSchema(resourceKey);
  const { data, error, mutate } = useAdminList(resourceKey, { filter, page, limit: PAGE_SIZE });

  const Icon = resourceIcon(resource.icon);
  const rows = data?.data ?? [];
  const total = data?.total ?? 0;
  const pages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const columns = resource.columns.filter((path) => path !== resource.title[0]);
  const titleRelation = relationOf(resource, resource.title[0]);
  const fieldByPath = new Map((fields ?? []).map((field) => [field.path, field]));
  const valuesOf = (row: Record<string, any>, path: string) => {
    const value = getPath(row, path);
    return (Array.isArray(value) ? value : value ? [value] : []).map(String);
  };

  return (
    <Card>
      <CardHeader className="pb-3">
        <CardTitle className="flex items-center gap-2 text-lg">
          <Icon className="h-5 w-5 text-muted-foreground" />
          {label ?? resource.label}
          {data && <Badge variant="secondary">{total.toLocaleString('pl-PL')}</Badge>}
        </CardTitle>
      </CardHeader>
      <CardContent className="space-y-3">
        {error ? (
          <p className="text-sm text-destructive">{error.message}</p>
        ) : !data ? (
          <Skeleton className="h-24 w-full" />
        ) : rows.length === 0 ? (
          <p className="text-sm text-muted-foreground">Brak rekordów.</p>
        ) : (
          <div className="overflow-x-auto rounded-md border">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{resource.singular}</TableHead>
                  {columns.map((path) => <TableHead key={path}>{fieldLabel(resource, path)}</TableHead>)}
                </TableRow>
              </TableHeader>
              <TableBody>
                {rows.map((row) => (
                  <TableRow key={row.id} className="cursor-pointer" onClick={() => (resource.editorPath ? router.push(`${resource.editorPath}/${row.id}`) : setRecordId(row.id))}>
                    <TableCell className="max-w-[22rem]">
                      {/* A button, so a record can be opened from the keyboard too. */}
                      <button type="button" className="block max-w-full truncate text-left font-medium hover:underline" title={row._label}>
                        {titleRelation ? `${resource.singular} …${row.id.slice(-6)}` : row._label}
                      </button>
                      {titleRelation && (
                        <RelationCell
                          relation={titleRelation}
                          values={valuesOf(row, resource.title[0])}
                          pageValues={rows.flatMap((entry) => valuesOf(entry, resource.title[0]))}
                        />
                      )}
                    </TableCell>
                    {columns.map((path) => (
                      <TableCell key={path}>
                        <Cell
                          resource={resource}
                          field={fieldByPath.get(path)}
                          path={path}
                          record={row}
                          pageValues={relationOf(resource, path) ? rows.flatMap((entry) => valuesOf(entry, path)) : []}
                        />
                      </TableCell>
                    ))}
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}

        {pages > 1 && (
          <div className="flex items-center justify-end gap-2 text-sm">
            <span className="text-muted-foreground">Strona {page} z {pages}</span>
            <Button variant="outline" size="icon" disabled={page <= 1} onClick={() => setPage(page - 1)} aria-label="Poprzednia strona">
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <Button variant="outline" size="icon" disabled={page >= pages} onClick={() => setPage(page + 1)} aria-label="Następna strona">
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        )}
      </CardContent>

      <RecordSheet
        resourceKey={resourceKey}
        recordId={recordId}
        open={Boolean(recordId)}
        onOpenChange={(open) => !open && setRecordId(null)}
        onSaved={() => void mutate()}
        onDeleted={() => {
          setPage(1);
          void mutate();
          onDeleted?.();
        }}
      />
    </Card>
  );
}
