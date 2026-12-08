'use client';

import { useState } from 'react';
import { Check, Share2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { useToast } from '@/hooks/use-toast';

interface ArticleShareButtonProps {
  title: string;
  variant?: 'outline' | 'ghost' | 'default';
  size?: 'sm' | 'default' | 'icon';
}

/** Shares the post via native Web Share API or copies its URL to the clipboard. */
export function ArticleShareButton({ title, variant = 'outline', size = 'sm' }: ArticleShareButtonProps) {
  const { toast } = useToast();
  const [copied, setCopied] = useState(false);

  const handleShare = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) {
        await navigator.share({ title, url });
        return;
      }
      await navigator.clipboard.writeText(url);
      setCopied(true);
      toast({
        title: 'Skopiowano link',
        description: 'Adres postu został skopiowany do schowka.',
      });
      window.setTimeout(() => setCopied(false), 2000);
    } catch (err) {
      if ((err as Error)?.name !== 'AbortError') {
        toast({
          title: 'Błąd',
          description: 'Nie udało się udostępnić linku.',
          variant: 'destructive',
        });
      }
    }
  };

  return (
    <Button type="button" variant={variant} size={size} onClick={handleShare} className="gap-2">
      {copied ? <Check className="h-4 w-4 text-emerald-500" /> : <Share2 className="h-4 w-4" />}
      {size !== 'icon' && <span>{copied ? 'Skopiowano' : 'Udostępnij'}</span>}
    </Button>
  );
}
