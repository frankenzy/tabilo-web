'use client';

import * as DialogPrimitive from '@radix-ui/react-dialog';
import { AlertTriangle, CheckCircle2, ChevronDown, Info, Loader2, X } from 'lucide-react';
import {
  forwardRef, useEffect, useId, useLayoutEffect, useRef, useState,
  type ButtonHTMLAttributes, type ComponentType, type InputHTMLAttributes, type KeyboardEvent, type ReactNode, type SelectHTMLAttributes, type TextareaHTMLAttributes,
} from 'react';
import { cn } from '@/lib/utils';
import { useToastStore } from '@/stores/toast.store';

export type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

const BUTTON_VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-ink text-white enabled:hover:bg-black [a]:hover:bg-black',
  secondary: 'bg-surface text-ink ring-1 ring-inset ring-line enabled:hover:bg-sunken [a]:hover:bg-sunken',
  ghost: 'text-ink-2 enabled:hover:bg-sunken enabled:hover:text-ink',
  danger: 'bg-late text-white enabled:hover:bg-late-strong',
};

const BUTTON_SIZES: Record<ButtonSize, string> = {
  sm: 'h-11 px-4 text-sm gap-1.5 pointer-fine:h-9 pointer-fine:px-3',
  md: 'h-11 px-4 text-sm gap-2',
  lg: 'h-14 px-5 text-base gap-2',
};

export function buttonClass(variant: ButtonVariant, size: ButtonSize, className?: string): string {
  return cn(
    'inline-flex shrink-0 items-center justify-center rounded-(--radius-button) font-medium whitespace-nowrap transition-[color,background-color,box-shadow,transform] duration-(--duree-appui) ease-apple select-none enabled:active:scale-[0.97]',
    'not-aria-busy:disabled:bg-disabled not-aria-busy:disabled:text-disabled-ink not-aria-busy:disabled:ring-0',
    BUTTON_VARIANTS[variant],
    BUTTON_SIZES[size],
    className,
  );
}

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(function Button(
  { variant = 'primary', size = 'md', loading = false, disabled, className, children, type = 'button', ...props },
  ref,
) {
  return (
    <button
      ref={ref}
      type={type}
      disabled={disabled || loading}
      aria-busy={loading || undefined}
      className={buttonClass(variant, size, className)}
      {...props}
    >
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
});

export const CONTROL_OUTLINE =
  'ring-1 ring-inset ring-line outline-none transition-shadow duration-(--duree-micro) ease-apple ' +
  'hover:ring-line-strong/50 focus:ring-2 focus:ring-ink disabled:ring-line aria-[invalid=true]:ring-late';

const CONTROL = cn(
  'w-full rounded-(--radius-control) bg-surface px-3 text-base text-ink placeholder:text-ink-3 disabled:bg-sunken disabled:text-ink-3 sm:text-sm',
  CONTROL_OUTLINE,
);

interface FieldShellProps {
  label: string;
  error?: string;
  hint?: string;
  children: (ids: { id: string; describedBy?: string }) => ReactNode;
}

function FieldShell({ label, error, hint, children }: FieldShellProps) {
  const id = useId();
  const messageId = `${id}-message`;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-ink">
        {label}
      </label>
      {children({ id, describedBy: error || hint ? messageId : undefined })}
      {error ? (
        <p id={messageId} role="alert" className="text-sm text-late">
          {error}
        </p>
      ) : hint ? (
        <p id={messageId} className="text-sm text-ink-3">
          {hint}
        </p>
      ) : null}
    </div>
  );
}

interface FieldProps {
  label: string;
  error?: string;
  hint?: string;
}

interface InputProps extends InputHTMLAttributes<HTMLInputElement>, FieldProps {
  icon?: ComponentType<{ className?: string; 'aria-hidden'?: boolean }>;
  trailing?: ReactNode;
}

export const Input = forwardRef<HTMLInputElement, InputProps>(function Input(
  { label, error, hint, icon: Icon, trailing, className, ...props },
  ref,
) {
  return (
    <FieldShell label={label} error={error} hint={hint}>
      {({ id, describedBy }) => (
        <div className="relative">
          {Icon && <Icon className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-ink-3" aria-hidden />}
          <input
            ref={ref}
            id={id}
            aria-invalid={Boolean(error)}
            aria-describedby={describedBy}
            className={cn(CONTROL, 'h-12', Icon && 'pl-10', trailing && 'pr-12', className)}
            {...props}
          />
          {trailing && <div className="absolute inset-y-0 right-0.5 flex items-center">{trailing}</div>}
        </div>
      )}
    </FieldShell>
  );
});

export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement> & FieldProps>(
  function Textarea({ label, error, hint, className, ...props }, ref) {
    return (
      <FieldShell label={label} error={error} hint={hint}>
        {({ id, describedBy }) => (
          <textarea ref={ref} id={id} aria-invalid={Boolean(error)} aria-describedby={describedBy} className={cn(CONTROL, 'min-h-20 py-2', className)} {...props} />
        )}
      </FieldShell>
    );
  },
);

export const Select = forwardRef<HTMLSelectElement, SelectHTMLAttributes<HTMLSelectElement> & FieldProps>(function Select(
  { label, error, hint, className, children, ...props },
  ref,
) {
  return (
    <FieldShell label={label} error={error} hint={hint}>
      {({ id, describedBy }) => (
        <select ref={ref} id={id} aria-invalid={Boolean(error)} aria-describedby={describedBy} className={cn(CONTROL, 'h-12 pr-8', className)} {...props}>
          {children}
        </select>
      )}
    </FieldShell>
  );
});

export function FilterSelect({ label, className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  return (
    <label className={cn('relative', className)}>
      <span className="sr-only">{label}</span>
      <select
        className={cn('h-11 w-full appearance-none truncate rounded-(--radius-card) bg-surface pr-9 pl-3 text-sm font-medium text-ink', CONTROL_OUTLINE)}
        {...props}
      >
        {children}
      </select>
      <ChevronDown className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-ink-2" aria-hidden />
    </label>
  );
}

export function Checkbox({ label, hint, className, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  const id = useId();
  return (
    <div className={cn('flex items-start gap-2.5', className)}>
      <input id={id} type="checkbox" className="mt-3.5 size-4 shrink-0 accent-ink pointer-fine:mt-0.5" {...props} />
      <label htmlFor={id} className="flex-1 py-3 text-sm text-ink pointer-fine:py-0">
        {label}
        {hint && <span className="block text-sm text-ink-3">{hint}</span>}
      </label>
    </div>
  );
}

type BadgeTone = 'neutral' | 'wait' | 'late' | 'progress' | 'done' | 'muted' | 'brand';

const BADGE_TONES: Record<BadgeTone, string> = {
  neutral: 'bg-sunken text-ink-2',
  wait: 'bg-wait text-wait-ink',
  late: 'bg-late-soft text-late',
  progress: 'bg-progress-soft text-progress',
  done: 'bg-done-soft text-done',
  muted: 'bg-sunken text-ink-3',
  brand: 'bg-brand-soft text-brand-strong',
};

export function Switch({
  checked, onChange, disabled, label,
}: { checked: boolean; onChange: (checked: boolean) => void; disabled?: boolean; label: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      disabled={disabled}
      onClick={() => onChange(!checked)}
      className={cn(
        'relative inline-flex h-7 w-[52px] shrink-0 items-center rounded-full transition-colors duration-(--duree-micro) ease-apple before:absolute before:-inset-2 disabled:cursor-not-allowed disabled:opacity-45',
        checked ? 'bg-done' : 'bg-line-strong',
      )}
    >
      <span
        aria-hidden
        className={cn(
          'absolute left-[3px] h-[22px] w-[30px] rounded-full bg-white shadow-raised transition-transform duration-(--duree-micro) ease-apple',
          checked && 'translate-x-[16px]',
        )}
      />
    </button>
  );
}

export function Badge({ tone = 'neutral', className, children }: { tone?: BadgeTone; className?: string; children: ReactNode }) {
  return (
    <span className={cn('inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap', BADGE_TONES[tone], className)}>
      {children}
    </span>
  );
}

interface DialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description?: string;
  children: ReactNode;
  /** `sheet` : panneau latéral (détail) ; `modal` : boîte centrée, plein bas d'écran sur mobile. */
  variant?: 'modal' | 'sheet';
  /** Aucune fermeture possible : réponse obligatoire ou enregistrement en cours. */
  locked?: boolean;
}

/**
 * Laisse la fenêtre jouer sa sortie avant de prévenir le parent, qui la retire souvent aussitôt.
 * Radix appelle `onCloseAutoFocus` quand le contenu a quitté l'écran.
 */
export function useDialogExit(onClosed: () => void, locked = false) {
  const [open, setOpen] = useState(true);
  const leaving = useRef(false);
  useEffect(
    () => () => {
      leaving.current = false;
    },
    [],
  );
  return {
    open,
    onOpenChange: (next: boolean) => {
      if (next || locked) return;
      leaving.current = true;
      setOpen(false);
    },
    onCloseAutoFocus: () => {
      if (!leaving.current) return;
      leaving.current = false;
      onClosed();
      setOpen(true);
    },
  };
}

export function Dialog({ open, onOpenChange, title, description, children, variant = 'modal', locked = false }: DialogProps) {
  const exit = useDialogExit(() => onOpenChange(false), locked);
  // Nos fenêtres s'ouvrent sans déclencheur Radix : sans cela, le focus se perd à la fermeture. Lu au rendu, avant l'autofocus d'un champ.
  const opener = useRef<Element | null>(null);
  if (open && !opener.current && typeof document !== 'undefined') opener.current = document.activeElement;
  function onCloseAutoFocus() {
    exit.onCloseAutoFocus();
    if (opener.current instanceof HTMLElement) opener.current.focus({ preventScroll: true });
    opener.current = null;
  }
  return (
    <DialogPrimitive.Root open={open && exit.open} onOpenChange={exit.onOpenChange}>
      <DialogPrimitive.Portal>
        <DialogPrimitive.Overlay className="fixed inset-0 z-40 bg-ink/40 backdrop-blur-[2px] animate-fade-in" />
        <DialogPrimitive.Content
          onCloseAutoFocus={onCloseAutoFocus}
          className={cn(
            'fixed z-50 flex flex-col bg-surface shadow-pop focus:outline-none',
            variant === 'modal'
              ? 'inset-x-(--sheet-gap) bottom-(--sheet-gap) max-h-[92dvh] animate-sheet-up rounded-t-(--radius-dialog) rounded-b-(--radius-floating) sm:inset-auto sm:top-1/2 sm:left-1/2 sm:w-full sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:animate-pop-in sm:rounded-(--radius-dialog)'
              : 'inset-y-(--sheet-gap) right-(--sheet-gap) w-[calc(100%-2*var(--sheet-gap))] max-w-lg animate-slide-in-right rounded-(--radius-floating)',
          )}
        >
          <div className="flex items-start justify-between gap-4 px-5 pt-5 pb-3">
            <div>
              <DialogPrimitive.Title className="text-base font-semibold text-ink">{title}</DialogPrimitive.Title>
              {description ? (
                <DialogPrimitive.Description className="mt-1 text-sm text-ink-2">{description}</DialogPrimitive.Description>
              ) : (
                <DialogPrimitive.Description className="sr-only">{title}</DialogPrimitive.Description>
              )}
            </div>
            <DialogPrimitive.Close
              disabled={locked}
              className="-mt-1 -mr-1 grid size-11 shrink-0 place-items-center rounded-(--radius-button) bg-(--dialog-close-bg) text-ink-3 hover:bg-sunken hover:text-ink disabled:invisible pointer-fine:size-9"
              aria-label="Fermer"
            >
              <X className="size-4" aria-hidden />
            </DialogPrimitive.Close>
          </div>
          <div className="overflow-y-auto px-5 pb-5">{children}</div>
        </DialogPrimitive.Content>
      </DialogPrimitive.Portal>
    </DialogPrimitive.Root>
  );
}

export function DialogActions({ children }: { children: ReactNode }) {
  return <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">{children}</div>;
}

/** Bouton d'abandon d'une fenêtre : il passe par la même sortie que la croix. */
export function DialogCancel({ children = 'Annuler', ...props }: Pick<ButtonProps, 'children' | 'disabled' | 'variant'>) {
  return (
    <DialogPrimitive.Close asChild>
      <Button variant="secondary" {...props}>
        {children}
      </Button>
    </DialogPrimitive.Close>
  );
}

interface ConfirmDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  title: string;
  description: string;
  confirmLabel: string;
  onConfirm: () => void;
  loading?: boolean;
  danger?: boolean;
}

export function ConfirmDialog({ open, onOpenChange, title, description, confirmLabel, onConfirm, loading, danger }: ConfirmDialogProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange} title={title} description={description}>
      <DialogActions>
        <DialogCancel />
        <Button variant={danger ? 'danger' : 'primary'} loading={loading} onClick={onConfirm}>
          {confirmLabel}
        </Button>
      </DialogActions>
    </Dialog>
  );
}

export function ActivityIndicator({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={cn('size-5 text-ink-3', className)} aria-hidden>
      {Array.from({ length: 8 }, (_, i) => (
        <rect
          key={i}
          x="11"
          y="2"
          width="2"
          height="6"
          rx="1"
          fill="currentColor"
          transform={`rotate(${i * 45} 12 12)`}
          style={{ animation: `spoke 0.8s linear ${(i - 8) * 0.1}s infinite` }}
        />
      ))}
    </svg>
  );
}

export function Spinner({ label = 'Chargement…', className }: { label?: string; className?: string }) {
  return (
    <div role="status" className={cn('delayed-show flex flex-col items-center justify-center gap-2 py-10 text-sm text-ink-3', className)}>
      <ActivityIndicator className="size-6" />
      {label}
    </div>
  );
}

export function EmptyState({ icon, title, description, action }: { icon?: ReactNode; title: string; description?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-(--radius-card) bg-surface/60 px-6 py-14 text-center ring-1 ring-line/70">
      {icon && <div className="mb-2 grid size-12 place-items-center rounded-full bg-sunken text-ink-3">{icon}</div>}
      <p className="text-base font-semibold tracking-tight text-ink">{title}</p>
      {description && <p className="max-w-sm text-sm text-ink-2">{description}</p>}
      {action && <div className="mt-3">{action}</div>}
    </div>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex flex-col items-center gap-3 rounded-(--radius-card) bg-late-soft px-6 py-10 text-center">
      <AlertTriangle className="size-5 text-late" aria-hidden />
      <p className="text-sm text-ink">{message}</p>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Réessayer
        </Button>
      )}
    </div>
  );
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-lg bg-late-soft px-3 py-2 text-sm text-late">
      {message}
    </p>
  );
}

export function PageHeader({
  eyebrow, title, description, actions, className, compact = false,
}: { eyebrow?: ReactNode; title: string; description?: string; actions?: ReactNode; className?: string; /** Spec 064, R1 : titre et action sur une ligne au téléphone, sans la description. */ compact?: boolean }) {
  return (
    <header className={cn('mb-7 flex flex-wrap items-end justify-between gap-x-4 gap-y-3', compact && 'max-sm:mb-4 max-sm:flex-nowrap max-sm:items-center max-sm:gap-2', className)}>
      <div className="min-w-0">
        {eyebrow && <div className="mb-1.5 text-sm font-medium text-ink-3">{eyebrow}</div>}
        <h1 className={cn('text-3xl leading-[1.1] font-bold tracking-tight text-ink', compact && 'max-sm:text-2xl')}>{title}</h1>
        {description && <p className={cn('mt-1.5 max-w-2xl text-base text-ink-2', compact && 'max-sm:hidden')}>{description}</p>}
      </div>
      {actions && <div className={cn('flex flex-wrap items-center gap-2', compact && 'max-sm:flex-nowrap max-sm:gap-1')}>{actions}</div>}
    </header>
  );
}

/** Avec un titre, la carte porte ses marges ; sans titre, le contenu choisit les siennes. */
export function Card({ title, aside, className, children }: { title?: string; aside?: ReactNode; className?: string; children: ReactNode }) {
  return (
    <section className={cn('min-w-0 rounded-(--radius-card) bg-surface shadow-(--shadow-card) ring-1 ring-line/70', title && 'flex flex-col p-5 lg:p-6', className)}>
      {title && (
        <header className="mb-4 flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
          <h2 className="text-base font-semibold tracking-tight text-ink">{title}</h2>
          {aside && <div className="text-sm text-ink-3">{aside}</div>}
        </header>
      )}
      {children}
    </section>
  );
}

interface TabsProps<T extends string> {
  value: T;
  onChange: (value: T) => void;
  tabs: { value: T; label: ReactNode; count?: number; disabled?: boolean; title?: string }[];
  label: string;
}

/**
 * Le conteneur doit être `relative` ; chaque segment est enregistré avec `register(valeur)`.
 */
export function useSlidingIndicator<T extends string | number>(value: T) {
  const container = useRef<HTMLDivElement>(null);
  const items = useRef(new Map<T, HTMLElement>());
  const [box, setBox] = useState<{ left: number; top: number; width: number; height: number } | null>(null);
  useLayoutEffect(() => {
    const measure = () => {
      const element = items.current.get(value);
      if (element) setBox({ left: element.offsetLeft, top: element.offsetTop, width: element.offsetWidth, height: element.offsetHeight });
    };
    measure();
    const observer = new ResizeObserver(measure);
    if (container.current) observer.observe(container.current);
    return () => observer.disconnect();
  }, [value]);
  const register = (key: T) => (element: HTMLElement | null) => {
    if (element) items.current.set(key, element);
    else items.current.delete(key);
  };
  const indicator = box && (
    <span
      aria-hidden
      className="pointer-events-none absolute top-0 left-0 rounded-full bg-surface shadow-raised transition-transform duration-(--duree-micro) ease-apple"
      style={{ width: box.width, height: box.height, transform: `translate(${box.left}px, ${box.top}px)` }}
    />
  );
  return { container, register, indicator };
}

const KEY_STEPS: Record<string, (index: number, count: number) => number> = {
  ArrowRight: (index, count) => (index + 1) % count,
  ArrowLeft: (index, count) => (index - 1 + count) % count,
  Home: () => 0,
  End: (_, count) => count - 1,
};

/** Spec 061, R11 : flèches, Début et Fin déplacent le choix dans une rangée d'onglets ou de boutons radio. */
export function moveChoiceWithKeys(event: KeyboardEvent<HTMLElement>): void {
  const step = KEY_STEPS[event.key];
  if (!step) return;
  const choices = [...event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="tab"]:enabled, [role="radio"]:enabled')];
  const next = choices[step(choices.indexOf(document.activeElement as HTMLButtonElement), choices.length)];
  event.preventDefault();
  next?.focus();
  next?.click();
}

export function Tabs<T extends string>({ value, onChange, tabs, label }: TabsProps<T>) {
  const { container, register, indicator } = useSlidingIndicator(value);
  return (
    <div ref={container} role="tablist" aria-label={label} onKeyDown={moveChoiceWithKeys} className="relative flex gap-1 overflow-x-auto rounded-full bg-sunken/80 p-1">
      {indicator}
      {tabs.map((tab) => (
        <button
          key={tab.value}
          ref={register(tab.value)}
          role="tab"
          type="button"
          aria-selected={value === tab.value}
          tabIndex={value === tab.value ? 0 : -1}
          disabled={tab.disabled}
          title={tab.title}
          onClick={() => onChange(tab.value)}
          className={cn(
            'relative flex h-11 flex-1 items-center justify-center gap-1.5 rounded-full px-3.5 text-sm font-medium whitespace-nowrap transition-colors duration-(--duree-micro) focus-visible:-outline-offset-2 disabled:text-ink-3 pointer-fine:h-9',
            value === tab.value ? 'text-ink' : 'text-ink-2 enabled:hover:text-ink',
          )}
        >
          {tab.label}
          {tab.count !== undefined && (
            <span className={cn('tabular rounded-full px-1.5 text-xs', value === tab.value ? 'bg-ink text-white' : 'bg-line text-ink-2')}>
              {tab.count}
            </span>
          )}
        </button>
      ))}
    </div>
  );
}

export function Pagination({ page, pageSize, total, onChange }: { page: number; pageSize: number; total: number; onChange: (page: number) => void }) {
  const pages = Math.max(1, Math.ceil(total / pageSize));
  if (total <= pageSize) return null;
  return (
    <nav aria-label="Pagination" className="mt-4 flex items-center justify-between text-sm text-ink-2">
      <span className="tabular">
        Page {page} sur {pages} · {total} résultats
      </span>
      <div className="flex gap-2">
        <Button variant="secondary" size="sm" disabled={page <= 1} onClick={() => onChange(page - 1)}>
          Précédent
        </Button>
        <Button variant="secondary" size="sm" disabled={page >= pages} onClick={() => onChange(page + 1)}>
          Suivant
        </Button>
      </div>
    </nav>
  );
}

const TOAST_ICONS = {
  success: <CheckCircle2 className="size-4 text-done" aria-hidden />,
  error: <AlertTriangle className="size-4 text-late" aria-hidden />,
  alert: <AlertTriangle className="size-4 text-late" aria-hidden />,
  info: <Info className="size-4 text-progress" aria-hidden />,
};

export function Toaster() {
  const { toasts, dismiss } = useToastStore();
  return (
    <div aria-live="polite" className="no-print pointer-events-none fixed inset-x-0 top-3 z-[60] flex flex-col items-center gap-2 px-3">
      {toasts.map((toast) => (
        <div
          key={toast.id}
          role={toast.tone === 'error' || toast.tone === 'alert' ? 'alert' : 'status'}
          className="pointer-events-auto flex w-full max-w-sm items-start gap-3 rounded-[max(0.75rem,calc(var(--radius-dialog)-6px))] bg-surface/95 p-3 shadow-pop ring-1 ring-line backdrop-blur animate-toast-in"
        >
          <span className="mt-0.5">{TOAST_ICONS[toast.tone]}</span>
          <div className="min-w-0 flex-1">
            <p className="text-sm font-medium text-ink">{toast.title}</p>
            {toast.description && <p className="text-sm text-ink-2">{toast.description}</p>}
          </div>
          <button type="button" onClick={() => dismiss(toast.id)} className="-m-2 grid size-11 shrink-0 place-items-center rounded-full text-ink-3 hover:text-ink" aria-label="Fermer la notification">
            <X className="size-3.5" aria-hidden />
          </button>
        </div>
      ))}
    </div>
  );
}
