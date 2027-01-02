import { useCallback, useEffect, useRef, useState, type ClipboardEvent, type DragEvent } from 'react';
import { Bold, Heading2, Heading3, ImagePlus, Italic, Link2, List, ListOrdered, Loader2, Quote, Redo2, Undo2, type AppIcon } from '@/components/icons';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { useToast } from '@/hooks/use-toast';
import { getApiBaseUrl } from '@/lib/api-client';
import { uploadClientFiles } from '@/lib/upload';
import { cn } from '@/lib/utils';
import { t } from '@/i18n';
import { cleanPastedHtml, hasContent, imageHtml, linkHtml, normalizeLink, textToHtml, withAbsoluteMedia, withRelativeMedia } from './article-html';
import { articleBodyHtml } from './knowledge-utils';

interface ArticleBodyEditorProps {
  /** HTML as stored: media relative to the backend. */
  value: string;
  onChange: (html: string) => void;
  /** Raw HTML instead of the visual editor, for embeds and tables. */
  source: boolean;
  /** A picture is on its way; leaving the editor now would lose its place in the text. */
  onUploadingChange: (uploading: boolean) => void;
  labelledBy: string;
  describedBy?: string;
  invalid?: boolean;
}

type Block = 'h2' | 'h3' | 'ul' | 'ol' | 'blockquote' | 'a';
interface Formats {
  bold: boolean;
  italic: boolean;
  /** Elements the cursor is inside of. */
  within: Set<Block>;
}

const NO_FORMATS: Formats = { bold: false, italic: false, within: new Set() };
const INLINE_STYLED = ['span', 'font', 'b', 'strong', 'i', 'em', 'u', 'a'].map(tag => `${tag}[style]`).join(',');
const BLOCKS: Block[] = ['h2', 'h3', 'ul', 'ol', 'blockquote', 'a'];

/**
 * The article's text, written the way readers will see it. Built on the
 * browser's own editing commands, like the editor in the web panel: articles
 * hold tables, embeds and styles that a schema-based editor would drop.
 */
export function ArticleBodyEditor({ value, onChange, source, onUploadingChange, labelledBy, describedBy, invalid }: ArticleBodyEditorProps) {
  const { toast } = useToast();
  const editorRef = useRef<HTMLDivElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  /** Last HTML the editor itself reported; anything else in `value` came from outside and has to be shown. */
  const reportedRef = useRef<string | null>(null);
  /** Where the cursor was before a dialog or the file picker took the focus. */
  const rangeRef = useRef<Range | null>(null);
  const [formats, setFormats] = useState<Formats>(NO_FORMATS);
  const [uploading, setUploading] = useState(false);
  const [link, setLink] = useState<{ address: string; existing: boolean; error?: string } | null>(null);
  /** Elements the author's HTML came with; their styles are deliberate. */
  const ownStylesRef = useRef<WeakSet<Element>>(new WeakSet());
  /** Runs when the link dialog has given the focus back. */
  const afterDialogRef = useRef<(() => void) | null>(null);

  useEffect(() => {
    const editor = editorRef.current;
    if (!editor || source || value === reportedRef.current) return;
    editor.innerHTML = articleBodyHtml(value);
    reportedRef.current = value;
    ownStylesRef.current = new WeakSet(editor.querySelectorAll(INLINE_STYLED));
    rangeRef.current = null;
  }, [value, source]);

  const ancestor = (tag: string): HTMLElement | null => {
    const node = rangeRef.current?.commonAncestorContainer;
    const element = node instanceof Element ? node : node?.parentElement;
    const found = element?.closest<HTMLElement>(tag);
    return found && editorRef.current?.contains(found) && found !== editorRef.current ? found : null;
  };

  /** Remembers where the cursor is now; `false` when it is outside the text. */
  const readRange = (): boolean => {
    const selection = document.getSelection();
    if (!selection?.rangeCount) return false;
    const range = selection.getRangeAt(0);
    if (!editorRef.current?.contains(range.commonAncestorContainer)) return false;
    rangeRef.current = range.cloneRange();
    return true;
  };

  useEffect(() => {
    const onSelectionChange = () => {
      if (!readRange()) return;
      setFormats({
        bold: document.queryCommandState('bold'),
        italic: document.queryCommandState('italic'),
        within: new Set(BLOCKS.filter(tag => ancestor(tag))),
      });
    };
    document.addEventListener('selectionchange', onSelectionChange);
    return () => document.removeEventListener('selectionchange', onSelectionChange);
  }, []);

  const report = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;
    const html = withRelativeMedia(editor.innerHTML, getApiBaseUrl());
    reportedRef.current = hasContent(html) ? html : '';
    onChange(reportedRef.current);
  }, [onChange]);

  const selectRange = (range: Range) => {
    const selection = document.getSelection();
    selection?.removeAllRanges();
    selection?.addRange(range);
    rangeRef.current = range.cloneRange();
  };

  /** Changes the elements around the text without moving the cursor in it. */
  const keepingCursor = (change: () => void) => {
    const saved = readRange() ? rangeRef.current : null;
    const at = saved && { start: saved.startContainer, startOffset: saved.startOffset, end: saved.endContainer, endOffset: saved.endOffset };
    change();
    // Moving an element drops it from remembered ranges, so the position is read afresh.
    if (!at || !editorRef.current?.contains(at.start) || !editorRef.current.contains(at.end)) {
      readRange();
      return;
    }
    const range = document.createRange();
    range.setStart(at.start, at.startOffset);
    range.setEnd(at.end, at.endOffset);
    selectRange(range);
  };

  /**
   * When lines are joined, Chrome freezes how the text looked into a style,
   * including the colour of the current theme, unreadable in the other one.
   */
  const dropFrozenStyles = () => {
    const frozen = [...(editorRef.current?.querySelectorAll(INLINE_STYLED) ?? [])].filter(element => !ownStylesRef.current.has(element));
    if (frozen.length === 0) return;
    keepingCursor(() => {
      for (const element of frozen) {
        if (/^(SPAN|FONT)$/.test(element.tagName)) element.replaceWith(...element.childNodes);
        else element.removeAttribute('style');
      }
    });
  };

  /** Puts the cursor back where it was, or at the end of the text. */
  const focusEditor = () => {
    const editor = editorRef.current;
    if (!editor || (document.activeElement === editor && readRange())) return;
    const saved = rangeRef.current;
    editor.focus({ preventScroll: true });
    if (saved && editor.contains(saved.commonAncestorContainer)) {
      selectRange(saved);
      return;
    }
    const end = document.createRange();
    end.selectNodeContents(editor);
    end.collapse(false);
    selectRange(end);
  };

  const run = (command: string, argument?: string) => {
    focusEditor();
    document.execCommand('styleWithCSS', false, 'false');
    document.execCommand(command, false, argument);
    readRange();
    dropFrozenStyles();
    report();
  };

  const toggleBlock = (tag: 'h2' | 'h3' | 'blockquote') => {
    if (tag === 'blockquote' && formats.within.has('blockquote')) run('outdent');
    else run('formatBlock', formats.within.has(tag) ? 'p' : tag);
  };

  const toggleList = (tag: 'ul' | 'ol') => {
    focusEditor();
    const before = rangeRef.current?.collapsed ? rangeRef.current : null;
    const line = before?.startContainer.textContent;
    const offset = before?.startOffset ?? 0;
    document.execCommand(tag === 'ul' ? 'insertUnorderedList' : 'insertOrderedList');
    readRange();
    // Chrome replaces the line's text with a copy and leaves the cursor at its start.
    const copy = rangeRef.current?.startContainer;
    if (before && copy instanceof Text && copy.data === line) {
      const range = document.createRange();
      range.setStart(copy, offset);
      selectRange(range);
    }
    // It also leaves the list inside the paragraph it was made from, which is not valid HTML.
    const paragraph = ancestor(tag)?.parentElement;
    if (paragraph?.tagName === 'P') keepingCursor(() => paragraph.replaceWith(...paragraph.childNodes));
    // A line taken out of a list ends up outside any paragraph.
    if (!ancestor('p, li, h1, h2, h3, h4, h5, h6, blockquote, pre, td, th, div')) document.execCommand('formatBlock', false, 'p');
    dropFrozenStyles();
    report();
  };

  const onFocus = () => {
    document.execCommand('defaultParagraphSeparator', false, 'p');
    const editor = editorRef.current;
    if (!editor || hasContent(editor.innerHTML) || editor.querySelector('p, h2, h3, ul, ol, blockquote')) return;
    // Otherwise the first line stays bare text outside any paragraph.
    editor.innerHTML = '<p><br></p>';
    const start = document.createRange();
    start.setStart(editor.firstChild!, 0);
    selectRange(start);
  };

  const uploadImage = async (file: File) => {
    setUploading(true);
    onUploadingChange(true);
    try {
      const [uploaded] = await uploadClientFiles([file]);
      if (uploaded && editorRef.current) run('insertHTML', withAbsoluteMedia(imageHtml(uploaded.url), getApiBaseUrl()));
    } catch (error) {
      toast({
        title: t('Nie udało się dodać zdjęcia'),
        description: error instanceof Error ? error.message : undefined,
        variant: 'destructive',
      });
    } finally {
      setUploading(false);
      onUploadingChange(false);
    }
  };

  const onPaste = (event: ClipboardEvent) => {
    const { clipboardData } = event;
    const html = clipboardData.getData('text/html');
    const text = clipboardData.getData('text/plain');
    const image = [...clipboardData.files].find(file => file.type.startsWith('image/'));
    event.preventDefault();
    if (image && !text) {
      if (!uploading) void uploadImage(image);
      return;
    }
    const clean = html ? cleanPastedHtml(html) : '';
    document.execCommand('insertHTML', false, clean || textToHtml(text));
  };

  const onDrop = (event: DragEvent) => {
    const image = [...event.dataTransfer.files].find(file => file.type.startsWith('image/'));
    if (event.dataTransfer.files.length === 0) return;
    // Without this the browser would open the file instead of the app.
    event.preventDefault();
    if (image && !uploading) void uploadImage(image);
  };

  const openLink = () => {
    const anchor = ancestor('a');
    setLink({ address: anchor?.getAttribute('href') ?? '', existing: Boolean(anchor) });
  };

  /** Applied once the dialog is gone, because until then the text cannot hold a selection. */
  const closeLink = (action: () => void) => {
    afterDialogRef.current = action;
    setLink(null);
  };

  const selectWholeLink = () => {
    const anchor = ancestor('a');
    if (!anchor) return;
    const range = document.createRange();
    range.selectNodeContents(anchor);
    selectRange(range);
  };

  const applyLink = () => {
    if (!link) return;
    const href = normalizeLink(link.address);
    if (!href) {
      setLink({ ...link, error: t('To nie wygląda na adres strony.') });
      return;
    }
    closeLink(() => {
      focusEditor();
      selectWholeLink();
      if (rangeRef.current && !rangeRef.current.collapsed) run('createLink', href);
      else run('insertHTML', linkHtml(href, link.address.trim()));
    });
  };

  const removeLink = () =>
    closeLink(() => {
      focusEditor();
      selectWholeLink();
      run('unlink');
    });

  const tools: { icon: AppIcon; label: string; active?: boolean; onClick: () => void }[] = [
    { icon: Bold, label: t('Pogrubienie'), active: formats.bold, onClick: () => run('bold') },
    { icon: Italic, label: t('Kursywa'), active: formats.italic, onClick: () => run('italic') },
    { icon: Heading2, label: t('Nagłówek'), active: formats.within.has('h2'), onClick: () => toggleBlock('h2') },
    { icon: Heading3, label: t('Mniejszy nagłówek'), active: formats.within.has('h3'), onClick: () => toggleBlock('h3') },
    { icon: List, label: t('Lista punktowana'), active: formats.within.has('ul'), onClick: () => toggleList('ul') },
    { icon: ListOrdered, label: t('Lista numerowana'), active: formats.within.has('ol'), onClick: () => toggleList('ol') },
    { icon: Quote, label: t('Cytat'), active: formats.within.has('blockquote'), onClick: () => toggleBlock('blockquote') },
    { icon: Link2, label: t('Link'), active: formats.within.has('a'), onClick: openLink },
    { icon: ImagePlus, label: t('Wstaw zdjęcie'), onClick: () => fileRef.current?.click() },
    { icon: Undo2, label: t('Cofnij'), onClick: () => run('undo') },
    { icon: Redo2, label: t('Ponów'), onClick: () => run('redo') },
  ];

  if (source) {
    return (
      <textarea
        value={value}
        onChange={event => onChange(event.target.value)}
        spellCheck={false}
        autoCapitalize="off"
        autoCorrect="off"
        aria-labelledby={labelledBy}
        aria-describedby={describedBy}
        aria-invalid={invalid}
        placeholder="<p>…</p>"
        className="block min-h-[24rem] w-full resize-y rounded-xl border border-transparent bg-secondary px-4 py-3 font-mono text-sm leading-relaxed [field-sizing:content] focus-visible:border-primary focus-visible:outline-none aria-[invalid=true]:border-destructive"
      />
    );
  }

  return (
    <div className={cn('rounded-xl border bg-secondary focus-within:border-primary', invalid ? 'border-destructive' : 'border-transparent')}>
      <div
        role="toolbar"
        aria-label={t('Formatowanie')}
        data-tour="kze-toolbar"
        className="no-scrollbar sticky top-0 z-10 flex gap-0.5 overflow-x-auto rounded-t-xl border-b border-border bg-secondary p-1"
      >
        {tools.map(({ icon: Icon, label, active, onClick }) => {
          const busy = uploading && Icon === ImagePlus;
          return (
            <button
              key={label}
              type="button"
              aria-label={label}
              title={label}
              aria-pressed={active}
              disabled={busy}
              // Keeps the selection in the text, and the keyboard open.
              onMouseDown={event => event.preventDefault()}
              onClick={onClick}
              className={cn(
                'press grid h-10 w-10 shrink-0 place-items-center rounded-md',
                active ? 'bg-foreground text-background' : 'text-muted-foreground active:bg-accent active:text-foreground'
              )}
            >
              {busy ? <Loader2 className="h-[18px] w-[18px] animate-spin" /> : <Icon className="h-[18px] w-[18px]" />}
            </button>
          );
        })}
      </div>

      <div className="relative">
        {!value && (
          <p aria-hidden className="pointer-events-none absolute left-4 top-4 text-[1.0625rem] leading-7 text-muted-foreground">
            {t('Zacznij pisać…')}
          </p>
        )}
        <div
          ref={editorRef}
          contentEditable
          suppressContentEditableWarning
          role="textbox"
          aria-multiline="true"
          aria-labelledby={labelledBy}
          aria-describedby={describedBy}
          aria-invalid={invalid}
          onFocus={onFocus}
          onInput={event => {
            // Touching the text under the keyboard's suggestion would break the word being typed.
            if (!(event.nativeEvent as InputEvent).isComposing) dropFrozenStyles();
            report();
          }}
          onCompositionEnd={() => {
            dropFrozenStyles();
            report();
          }}
          onPaste={onPaste}
          onDrop={onDrop}
          className="article-body min-h-[18rem] px-4 pb-6 pt-4 outline-none"
        />
      </div>

      <input
        ref={fileRef}
        type="file"
        accept="image/*"
        className="hidden"
        onChange={event => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) void uploadImage(file);
        }}
      />

      <Dialog open={link !== null} onOpenChange={open => !open && setLink(null)}>
        <DialogContent
          onCloseAutoFocus={event => {
            event.preventDefault();
            const action = afterDialogRef.current;
            afterDialogRef.current = null;
            if (action) action();
            else focusEditor();
          }}
        >
          <DialogHeader>
            <DialogTitle>{link?.existing ? t('Edytuj link') : t('Dodaj link')}</DialogTitle>
            <DialogDescription>{t('Zaznaczony tekst będzie prowadził pod ten adres.')}</DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <Input
              value={link?.address ?? ''}
              onChange={event => setLink(current => current && { ...current, address: event.target.value, error: undefined })}
              onKeyDown={event => {
                if (event.key !== 'Enter') return;
                event.preventDefault();
                applyLink();
              }}
              inputMode="url"
              autoCapitalize="off"
              autoComplete="off"
              placeholder="https://"
              aria-label={t('Adres strony')}
              aria-invalid={Boolean(link?.error)}
            />
            {link?.error && <p role="alert" className="text-sm font-medium text-destructive">{link.error}</p>}
          </div>
          <DialogFooter>
            <Button type="button" onClick={applyLink}>{t('Zapisz')}</Button>
            {link?.existing && (
              <Button type="button" variant="ghost" className="text-destructive" onClick={removeLink}>{t('Usuń link')}</Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
