import { forwardRef, type ComponentProps, type ReactNode } from 'react';
import { Loader2, Search, X } from '@/components/icons';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';

interface SearchFieldProps extends Omit<ComponentProps<'input'>, 'value' | 'onChange' | 'type'> {
  value: string;
  onChange: (value: string) => void;
  /** Results are on their way: the lens becomes a spinner. */
  loading?: boolean;
  /** Extra control inside the field, at its right end (barcode, filters). */
  trailing?: ReactNode;
  /** Classes of the wrapper; the field itself always looks the same. */
  className?: string;
}

/** The one search field of the app: the form input with a lens and a clear button. */
export const SearchField = forwardRef<HTMLInputElement, SearchFieldProps>(function SearchField(
  { value, onChange, loading, trailing, className, placeholder, 'aria-label': ariaLabel, ...props },
  ref
) {
  return (
    <div className={cn('relative', className)}>
      {loading ? (
        <Loader2 aria-hidden className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-muted-foreground" />
      ) : (
        <Search aria-hidden className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
      )}
      <Input
        ref={ref}
        type="search"
        enterKeyHint="search"
        autoComplete="off"
        value={value}
        onChange={event => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={ariaLabel ?? placeholder}
        className={cn('pl-11 [&::-webkit-search-cancel-button]:hidden', trailing ? 'pr-24' : 'pr-12')}
        {...props}
      />
      <div className="absolute inset-y-0 right-1.5 flex items-center">
        {value && (
          <button
            type="button"
            onClick={() => onChange('')}
            aria-label={t('Wyczyść wyszukiwanie')}
            className="press grid h-9 w-9 place-items-center rounded-md text-muted-foreground active:text-foreground"
          >
            <X className="h-4 w-4" />
          </button>
        )}
        {trailing}
      </div>
    </div>
  );
});
