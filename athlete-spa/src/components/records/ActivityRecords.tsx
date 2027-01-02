import { Trophy } from '@/components/icons';
import type { RecordItem } from '@/components/records/activity-records';
import { CardHeading } from '@/components/ui/section';
import { plural, t } from '@/i18n';

/** Records broken in one activity: the result, how much better it is and what it beat. */
export function ActivityRecords({ items }: { items: RecordItem[] }) {
  if (items.length === 0) return null;

  return (
    <section className="rounded-2xl bg-card p-4">
      <CardHeading
        icon={
          <span className="grid h-10 w-10 shrink-0 place-items-center rounded-md bg-gold text-black">
            <Trophy className="h-5 w-5" />
          </span>
        }
        title={t('Pobite rekordy')}
        note={plural(items.length, 'rekord', 'rekordy', 'rekordów')}
      />

      <ul className="mt-4 grid grid-cols-1 gap-2.5">
        {items.map(item => (
          <li key={item.key} className="rounded-xl border border-food/30 bg-background/80 p-3">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="break-words text-sm font-bold">{item.title}</p>
                {item.detail && <p className="text-xs text-muted-foreground">{item.detail}</p>}
              </div>
              <div className="max-w-[45%] shrink-0 text-right tabular-nums">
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
