import { ChevronDown, MessageCircle } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import carteClient from '@/assets/marketing/carte-client.webp';
import { Brand } from '@/components/layouts/brand';
import { offerLines } from '@/components/pages/event-pass/event-pass-logic';
import { whatsappLink } from '@/components/pages/subscription/subscription-logic';
import { ButtonLink } from '@/components/ui/button-link';
import { LEGAL_CONTACT } from '@/constants/legal';
import type { EventOffer } from '@/contracts';
import { cn } from '@/lib/utils';
import { formatMoney } from '@/utils/money';
import { geistSerif } from './marketing-fonts';
import { featureLines, limitLines, moduleCount, type PublicPlan } from './marketing-logic';
import { PAGE_WIDTH, SECTION_TITLE } from './marketing-styles';
import { Springy } from './springy';
import { TableFour } from './table-four';

const WHATSAPP_LINK = whatsappLink(LEGAL_CONTACT, 'Bonjour, je voudrais des renseignements sur TABILO pour mon établissement.');
const SUMMARY = 'flex cursor-pointer list-none items-center justify-between gap-4 [&::-webkit-details-marker]:hidden';
const INLINE_LINK = 'inline-flex min-h-11 items-center font-medium underline underline-offset-4';

const QUESTIONS = [
  { question: 'Comment mes clients paient-ils ?', answer: 'Comme aujourd’hui, auprès de votre équipe. TABILO note ce qui est réglé ; l’argent ne passe pas par lui.' },
  { question: 'Faut-il Internet ?', answer: 'Oui, pour vos clients et pour votre équipe. Une connexion de téléphone suffit.' },
  {
    question: 'Que se passe-t-il après l’essai ?',
    answer: 'Vous choisissez une formule. Sans paiement, le service continue 7 jours, dans la limite des 10 commandes, puis s’arrête. Vos données ne sont pas effacées.',
  },
];

function SummaryChevron() {
  return <ChevronDown className="size-5 shrink-0 text-ink-3 transition-transform duration-(--duree-micro) group-open:rotate-180" aria-hidden />;
}

function WhatsAppLink({ children }: { children: string }) {
  return (
    <a href={WHATSAPP_LINK} target="_blank" rel="noreferrer" className={`${INLINE_LINK} gap-2 text-ink`}>
      <MessageCircle className="size-5 text-done" aria-hidden />
      {children}
    </a>
  );
}

function Actions() {
  return (
    <div className="flex flex-col items-start gap-x-6 gap-y-3 sm:flex-row">
      <div className="flex flex-col items-center gap-2 max-sm:w-full">
        <ButtonLink href="/inscription" size="lg" className="px-8 max-sm:w-full">
          Créer mon établissement
        </ButtonLink>
        <p className="text-sm text-ink-2">Essai gratuit : 3 jours, 10 commandes</p>
      </div>
      <div className="flex min-h-14 items-center max-sm:w-full max-sm:justify-center">
        <WhatsAppLink>Écrire sur WhatsApp</WhatsAppLink>
      </div>
    </div>
  );
}

function Hero() {
  return (
    <section className={`${PAGE_WIDTH} grid grid-cols-1 items-center gap-10 pt-8 lg:grid-cols-[1.2fr_1fr] lg:pt-14`}>
      <div className="lg:pb-14">
        <h1 className={cn(geistSerif.className, 'text-4xl leading-none tracking-tight text-ink sm:text-5xl lg:text-6xl xl:text-7xl')}>
          Scanner, <span className="block">c’est commander.</span>
        </h1>
        <p className="mt-4 text-lg text-ink-2">Maquis, restaurant, café : vos clients commandent depuis leur table.</p>
        <div className="mt-6">
          <Actions />
        </div>
      </div>
      <div className="relative mx-auto h-88 w-full max-w-sm sm:h-120">
        <div className="absolute inset-0 overflow-hidden">
          <Image
            src={carteClient}
            alt="La carte du restaurant sur le téléphone du client, avec la photo et le prix de chaque plat"
            unoptimized
            priority
            className="absolute top-0 right-2 w-56 rounded-4xl border-8 border-ink sm:w-72"
          />
        </div>
        <Springy className="absolute bottom-8 left-2 w-40 sm:w-48">
          {/* eslint-disable-next-line @next/next/no-img-element -- SVG produit par /qr-exemple */}
          <img src="/qr-exemple" alt="Le chevalet QR posé sur la table 4" width={1000} height={1240} draggable={false} className="h-auto w-full -rotate-3 rounded-2xl shadow-(--shadow-pop)" />
          <span aria-hidden className="absolute -top-2 -right-2 size-6 animate-marketing-drop rounded-full bg-brand" />
        </Springy>
      </div>
    </section>
  );
}

const PRICE_CARD = 'rounded-(--radius-card) bg-surface px-6 py-5 ring-1 ring-line';

function Price({ amountMinor, period }: { amountMinor: number; period: string }) {
  return (
    <p className="mt-1 text-ink-2">
      <span className="tabular text-3xl font-semibold tracking-tight whitespace-nowrap text-ink">{formatMoney(amountMinor, 'XOF')}</span> {period}
    </p>
  );
}

function Plan({ plan, previous }: { plan: PublicPlan; previous: PublicPlan | undefined }) {
  return (
    <li className={PRICE_CARD}>
      <h3 className="text-lg font-semibold text-ink">{plan.name}</h3>
      <Price amountMinor={plan.monthlyPriceMinor} period="par mois" />
      <ul className="mt-3 flex flex-col gap-1 font-medium text-ink">
        {limitLines(plan).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {plan.features.length > 0 && (
        <details className="group mt-3 border-t border-line">
          <summary className={`${SUMMARY} min-h-11 text-ink`}>
            {moduleCount(plan)}
            <SummaryChevron />
          </summary>
          <ul className="flex flex-col gap-1.5 text-ink-2">
            {featureLines(plan, previous).map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </details>
      )}
    </li>
  );
}

function EventOfferCard({ offer }: { offer: EventOffer }) {
  return (
    <li className={PRICE_CARD}>
      <h3 className="text-lg font-semibold text-ink">{offer.name}</h3>
      <Price amountMinor={offer.priceMinor} period="une fois" />
      <ul className="mt-3 flex flex-col gap-1 font-medium text-ink">
        {offerLines(offer).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </li>
  );
}

const PRICE_TAB =
  'relative flex h-12 cursor-pointer items-center justify-center rounded-lg px-4 font-medium text-ink-2 has-checked:bg-surface has-checked:text-ink has-checked:shadow-sm has-focus-visible:outline-2 has-focus-visible:outline-brand';
const PRICE_TAB_INPUT = 'absolute inset-0 size-full cursor-pointer opacity-0';

function PriceTabs() {
  return (
    <fieldset className="mt-6 grid grid-cols-2 gap-1 rounded-xl bg-sunken p-1">
      <legend className="sr-only">Type d’offre</legend>
      <label className={PRICE_TAB}>
        <input type="radio" name="offre" defaultChecked className={PRICE_TAB_INPUT} />
        Abonnement
      </label>
      <label className={PRICE_TAB}>
        <input type="radio" name="offre" id="offre-evenementiel" className={PRICE_TAB_INPUT} />
        Événementiel
      </label>
    </fieldset>
  );
}

function SubscriptionPanel({ plans }: { plans: PublicPlan[] }) {
  return (
    <div className="mt-4 group-has-[#offre-evenementiel:checked]/prix:hidden">
      {plans.length === 0 ? (
        <WhatsAppLink>Demander les prix sur WhatsApp</WhatsAppLink>
      ) : (
        <ul aria-label="Abonnement" className="grid grid-cols-1 gap-4 lg:grid-cols-3 lg:gap-6">
          {plans.map((plan, index) => (
            <Plan key={plan.name} plan={plan} previous={plans[index - 1]} />
          ))}
        </ul>
      )}
      <div className="mt-6 lg:mt-8">
        <Actions />
      </div>
    </div>
  );
}

function EventPanel({ offers }: { offers: EventOffer[] }) {
  return (
    <div className="mt-4 hidden group-has-[#offre-evenementiel:checked]/prix:block">
      <ul aria-label="Événementiel" className="grid grid-cols-1 gap-4 lg:grid-cols-2 lg:gap-6">
        {offers.map((offer) => (
          <EventOfferCard key={offer.key} offer={offer} />
        ))}
      </ul>
      <ButtonLink href="/inscription?type=evenement" size="lg" className="mt-6 px-8 max-sm:w-full lg:mt-8">
        Préparer mon événement
      </ButtonLink>
    </div>
  );
}

interface MarketingPageProps {
  plans: PublicPlan[];
  eventOffers: EventOffer[];
}

function Prices({ plans, eventOffers }: MarketingPageProps) {
  const hasEventOffers = eventOffers.length > 0;
  return (
    <section id="prix" aria-labelledby="prix-titre" className={`${PAGE_WIDTH} group/prix scroll-mt-20 py-12 lg:py-20`}>
      <h2 id="prix-titre" className={SECTION_TITLE}>
        Combien ça coûte ?
      </h2>
      <p className="mt-3 text-lg text-ink-2">QR, écran du serveur et caisse compris.</p>
      {hasEventOffers && <PriceTabs />}
      <SubscriptionPanel plans={plans} />
      {hasEventOffers && <EventPanel offers={eventOffers} />}
    </section>
  );
}

function Questions() {
  return (
    <section aria-labelledby="questions-titre" className={`${PAGE_WIDTH} grid grid-cols-1 gap-x-16 gap-y-4 pb-12 lg:grid-cols-[1fr_2fr] lg:pb-20`}>
      <h2 id="questions-titre" className={SECTION_TITLE}>
        Avant de commencer
      </h2>
      <div className="divide-y divide-line border-y border-line">
        {QUESTIONS.map(({ question, answer }) => (
          <details key={question} className="group">
            <summary className={`${SUMMARY} min-h-14 py-3 text-lg font-medium text-ink`}>
              {question}
              <SummaryChevron />
            </summary>
            <p className="pb-5 text-lg text-ink-2">{answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-line">
      <div className={`${PAGE_WIDTH} flex flex-col gap-3 py-6 text-sm text-ink-2`}>
        <nav aria-label="Informations légales" className="flex flex-wrap gap-x-6">
          <Link href="/cgu" className={INLINE_LINK}>
            Conditions d’utilisation
          </Link>
          <Link href="/confidentialite" className={INLINE_LINK}>
            Confidentialité
          </Link>
        </nav>
        <p>
          Photos recadrées, Wikimedia Commons : alloco poulet par Papischou, serveur par Hnkamwa,{' '}
          <a href="https://creativecommons.org/licenses/by-sa/4.0/deed.fr" className={INLINE_LINK}>
            CC BY-SA 4.0
          </a>
        </p>
      </div>
    </footer>
  );
}

export function MarketingPage({ plans, eventOffers }: MarketingPageProps) {
  return (
    <div data-espace="gestion" className="overflow-x-clip">
      <header className="sticky top-0 z-10 border-b border-line bg-paper">
        <div className={`${PAGE_WIDTH} flex h-16 items-center justify-between`}>
          <Brand className="text-lg" />
          <Link href="/login" className={`${INLINE_LINK} text-ink`}>
            Se connecter
          </Link>
        </div>
      </header>
      <main>
        <Hero />
        <TableFour />
        <Prices plans={plans} eventOffers={eventOffers} />
        <Questions />
      </main>
      <Footer />
    </div>
  );
}
