'use client';

import Link from 'next/link';
import { Badge } from '@/components/ui/badge';
import { getPath, useLookupValues, type AdminRecord } from '@/lib/admin/client';
import { optionLabel, relationOf, type AdminResource, type FieldMeta, type RelationConfig } from '@/lib/admin/resources';
import { resolveStoredImageUrl } from '@/lib/upload';

const dateTime = new Intl.DateTimeFormat('pl-PL', {
  day: '2-digit',
  month: '2-digit',
  year: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

export function formatDate(value: unknown): string {
  const date = new Date(value as string);
  return Number.isNaN(date.getTime()) ? String(value) : dateTime.format(date);
}

/** Names of related records; every cell of a column shares one request for the whole page. */
export function RelationCell({ relation, values, pageValues }: { relation: RelationConfig; values: string[]; pageValues: string[] }) {
  const { items, isLoading } = useLookupValues(relation.resource, pageValues, relation.valueField);
  if (values.length === 0) return <span className="text-muted-foreground">—</span>;
  const byValue = new Map(items.map((item) => [item.value, item]));
  const shown = values.slice(0, 2);
  return (
    <span className="flex flex-wrap items-center gap-1">
      {shown.map((value) => {
        const item = byValue.get(value);
        if (!item) {
          return (
            <span key={value} className="font-mono text-xs text-muted-foreground" title={value}>
              {isLoading ? '…' : value.length > 12 ? `…${value.slice(-6)}` : value}
            </span>
          );
        }
        return (
          <Link
            key={value}
            href={`/admin/data/${relation.resource}?record=${item.id}`}
            className="max-w-[14rem] truncate underline-offset-2 hover:underline"
            onClick={(event) => event.stopPropagation()}
            title={item.sublabel ? `${item.label} — ${item.sublabel}` : item.label}
          >
            {item.label}
          </Link>
        );
      })}
      {values.length > shown.length && <Badge variant="secondary">+{values.length - shown.length}</Badge>}
    </span>
  );
}

/** One value of a record in a table, by the kind of its field. */
export function Cell({ resource, field, path, record, pageValues }: { resource: AdminResource; field: FieldMeta | undefined; path: string; record: AdminRecord; pageValues: string[] }) {
  const value = getPath(record, path);
  const relation = relationOf(resource, path);
  const widget = resource.fields?.[path]?.widget;

  if (relation) {
    const values = (Array.isArray(value) ? value : value ? [value] : []).map(String);
    return <RelationCell relation={relation} values={values} pageValues={pageValues} />;
  }
  if (value === undefined || value === null || value === '') return <span className="text-muted-foreground">—</span>;
  if (typeof value === 'boolean') {
    return <Badge variant={value ? 'default' : 'outline'}>{value ? 'Tak' : 'Nie'}</Badge>;
  }
  if (field?.kind === 'date') return <span className="whitespace-nowrap tabular-nums">{formatDate(value)}</span>;
  if (widget === 'image' && typeof value === 'string') {
    return (
      // eslint-disable-next-line @next/next/no-img-element
      <img src={resolveStoredImageUrl(value)} alt="" className="h-9 w-9 rounded-md border object-cover" loading="lazy" />
    );
  }
  if (Array.isArray(value)) {
    if (value.length === 0) return <span className="text-muted-foreground">—</span>;
    if (value.every((entry) => typeof entry === 'string')) {
      return (
        <span className="flex flex-wrap gap-1">
          {(value as string[]).slice(0, 3).map((entry) => (
            <Badge key={entry} variant="secondary" className="font-normal">
              {optionLabel(resource, path, entry)}
            </Badge>
          ))}
          {value.length > 3 && <Badge variant="outline">+{value.length - 3}</Badge>}
        </span>
      );
    }
    return <span className="text-muted-foreground">{value.length} poz.</span>;
  }
  if (typeof value === 'number') {
    return <span className="tabular-nums">{Number.isInteger(value) ? value : Math.round(value * 100) / 100}</span>;
  }
  if (typeof value === 'object') return <span className="text-muted-foreground">{'{…}'}</span>;
  if (field?.enum) return <Badge variant="outline">{optionLabel(resource, path, String(value))}</Badge>;
  const text = String(value);
  return (
    <span className="block max-w-[18rem] truncate" title={text}>
      {text}
    </span>
  );
}
