'use client';

import { Check } from 'lucide-react';
import Image, { type StaticImageData } from 'next/image';
import { useEffect, useRef, useState, type ReactNode, type RefObject } from 'react';
import { SlideToConfirm } from '@/components/ui/slide-to-confirm';
import allocoPoulet from '@/assets/marketing/alloco-poulet.webp';
import garba from '@/assets/marketing/garba.webp';
import { cn } from '@/lib/utils';
import { formatMoney } from '@/utils/money';

const DISHES = [
  { name: 'Garba', priceMinor: 1500, photo: garba },
  { name: 'Alloco poulet', priceMinor: 3000, photo: allocoPoulet },
];
const TOTAL_MINOR = DISHES.reduce((sum, dish) => sum + dish.priceMinor, 0);
const TOTAL = formatMoney(TOTAL_MINOR, 'XOF');
const NOTHING = formatMoney(0, 'XOF');
const PAYMENT_DELAY_MS = 700;

function useEnteredView(ref: RefObject<HTMLElement | null>): boolean {
  const [entered, setEntered] = useState(false);
  useEffect(() => {
    if (!ref.current || entered) return;
    const observer = new IntersectionObserver(([entry]) => entry.isIntersecting && setEntered(true), { threshold: 0.6 });
    observer.observe(ref.current);
    return () => observer.disconnect();
  }, [ref, entered]);
  return entered;
}

function Step({ id, who, title, text, children }: { id: string; who: string; title: string; text: string; children: ReactNode }) {
  return (
    <section id={id} aria-labelledby={`${id}-titre`} className="grid scroll-mt-20 grid-cols-1 items-center gap-8 lg:grid-cols-2 lg:gap-16">
      <div>
        <span aria-hidden className="mb-4 flex w-3 flex-col items-center">
          <span className="h-12 w-px bg-line-strong" />
          <span className="size-3 rounded-full bg-brand" />
        </span>
        <p className="font-medium text-brand-strong">{who}</p>
        <h2 id={`${id}-titre`} className="mt-1 text-3xl leading-tight font-semibold tracking-tight text-balance text-ink sm:text-4xl">
          {title}
        </h2>
        <p className="mt-3 max-w-md text-lg text-ink-2">{text}</p>
      </div>
      <div className="mx-auto w-full max-w-sm">{children}</div>
    </section>
  );
}

const CARD = 'rounded-(--radius-card) bg-surface shadow-(--shadow-card) ring-1 ring-line';

function Dish({ photo, name, children }: { photo: StaticImageData; name: string; children: ReactNode }) {
  return (
    <li className="flex items-center gap-3 py-2">
      <Image src={photo} alt="" unoptimized className="size-14 rounded-xl object-cover" />
      <span className="flex-1 font-medium text-ink">{name}</span>
      {children}
    </li>
  );
}

function GuestOrder({ sent, onSend }: { sent: boolean; onSend: () => void }) {
  const confirmation = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (sent) confirmation.current?.focus({ preventScroll: true });
  }, [sent]);

  return (
    <div className={cn(CARD, 'p-4')}>
      <ul>
        {DISHES.map((dish) => (
          <Dish key={dish.name} {...dish}>
            <span className="tabular text-ink-2">{formatMoney(dish.priceMinor, 'XOF')}</span>
          </Dish>
        ))}
      </ul>
      <div className="mt-3 flex h-16 items-center justify-center">
        {sent ? (
          <p ref={confirmation} tabIndex={-1} className="flex animate-fade-in items-center gap-2 font-semibold text-done outline-none">
            <Check className="size-5" aria-hidden />
            Commande envoyée au serveur
          </p>
        ) : (
          <SlideToConfirm label="Commander" detail={TOTAL} ariaLabel={`Commander, ${TOTAL}`} busy={false} onConfirm={onSend} />
        )}
      </div>
    </div>
  );
}

function WaiterOrder({ sent }: { sent: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const arrives = useEnteredView(ref) && sent;
  return (
    <div ref={ref}>
      <div key={String(arrives)} data-testid="marketing-serveur" className={cn(CARD, 'overflow-hidden', arrives && 'animate-rise')}>
        <div className="flex items-center gap-3 bg-sunken/70 p-3">
          <span className="grid size-12 place-items-center rounded-xl bg-wait text-xl font-bold text-wait-ink">4</span>
          <span>
            <span className="rounded-full bg-wait px-2.5 py-0.5 text-xs font-semibold text-wait-ink">À préparer</span>
            <span className="mt-1 block text-sm text-ink-2">{sent ? 'Votre commande, à l’instant' : 'Commande d’exemple'}</span>
          </span>
        </div>
        <ul className="px-3 py-1">
          {DISHES.map((dish) => (
            <Dish key={dish.name} {...dish}>
              <span className="tabular rounded-md px-2 py-1 font-bold text-ink ring-1 ring-line">×1</span>
            </Dish>
          ))}
        </ul>
      </div>
    </div>
  );
}

function ManagerCash({ sent }: { sent: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  const watched = useEnteredView(ref) && sent;
  const [paid, setPaid] = useState(false);
  useEffect(() => {
    if (!watched) return;
    const timer = setTimeout(() => setPaid(true), PAYMENT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [watched]);

  const rows = [
    { label: 'Servi', amount: TOTAL, tone: 'text-ink' },
    { label: 'Encaissé', amount: paid ? TOTAL : NOTHING, tone: paid ? 'text-done' : 'text-ink-3' },
    { label: 'Reste à encaisser', amount: paid ? NOTHING : TOTAL, tone: paid ? 'text-ink-3' : 'text-pay' },
  ];
  return (
    <div ref={ref} data-testid="marketing-gerant" className={cn(CARD, 'px-5 py-2')}>
      <dl className="divide-y divide-line">
        {rows.map(({ label, amount, tone }) => (
          <div key={label} className="flex items-baseline justify-between gap-3 py-4">
            <dt className="text-ink-2">{label}</dt>
            <dd key={amount} className={cn('tabular animate-fade-in text-2xl font-semibold whitespace-nowrap', tone)}>
              {amount}
            </dd>
          </div>
        ))}
      </dl>
      <p role="status" className="border-t border-line py-3 text-sm text-ink-2">
        {paid ? 'La table 4 a payé.' : 'La table 4 a mangé, elle n’a pas encore payé.'}
      </p>
    </div>
  );
}

/** Spec 066, R9 et R10 : la même commande, de la table à la caisse. Sans geste, l'exemple est déjà complet. */
export function TableFour() {
  const [sent, setSent] = useState(false);
  return (
    <div className="mx-auto flex max-w-5xl flex-col gap-16 px-5 py-16 lg:gap-24 lg:py-24">
      <Step id="table" who="Le client" title="Même sans lire, on commande." text="Il scanne le QR de sa table et choisit avec les photos. Essayez à sa place : glissez pour commander.">
        <GuestOrder sent={sent} onSend={() => setSent(true)} />
      </Step>
      <Step id="serveur" who="Le serveur" title="Table 4. Garba, alloco poulet. C’est parti." text="La commande arrive aussitôt sur son téléphone, avec la table et les plats.">
        <WaiterOrder sent={sent} />
      </Step>
      <Step id="gerant" who="Le gérant" title="Servi. Encaissé. Reste à encaisser." text="Pendant le service, vous voyez ce qui est payé et ce qui ne l’est pas encore.">
        <ManagerCash sent={sent} />
      </Step>
    </div>
  );
}
