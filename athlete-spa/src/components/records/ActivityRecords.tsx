import { Trophy } from 'lucide-react';
import type { RecordItem } from '@/components/records/activity-records';
import { plural, t } from '@/i18n';

/** Records broken in one activity: the result, how much better it is and what it beat. */
export function ActivityRecords({ items }: { items: RecordItem[] }) {
  if (items.length === 0) return null;

  return (
    <section className="rounded-2xl bg-food/15 p-4">
      <div className="flex items-center gap-2.5">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-xl bg-food text-black">
          <Trophy className="h-5 w-5" />
        </span>
        <div>
          <h3 className="text-[15px] font-bold">{t('Pobite rekordy')}</h3>
          <p className="text-xs text-muted-foreground">{plural(items.length, 'rekord', 'rekordy', 'rekordów')}</p>
        </div>
      </div>

      <ul className="mt-4 grid gap-2.5">
        {items.map(item => (
          <li key={item.key} className="rounded-xl border border-food/30 bg-background/80 p-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="text-sm font-bold">{item.title}</p>
                {item.detail && <p className="text-xs text-muted-foreground">{item.detail}</p>}
              </div>
              <div className="shrink-0 text-right tabular-nums">
                <p className="text-sm font-bold">{item.value}</p>
                {item.gain && <p className="text-xs font-semibold text-food">{item.gain}</p>}
              </div>
            </div>
            {item.previous && (
              <p className="mt-2 border-t border-border/50 pt-2 text-xs text-muted-foreground">{item.previous}</p>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
