import { ChevronDown, MessageCircle } from 'lucide-react';
import Image from 'next/image';
import Link from 'next/link';
import carteClient from '@/assets/marketing/carte-client.webp';
import menus from '@/assets/marketing/menus.webp';
import qr from '@/assets/marketing/qr.webp';
import tables from '@/assets/marketing/tables.webp';
import { Brand } from '@/components/layouts/brand';
import { whatsappLink } from '@/components/pages/subscription/subscription-logic';
import { ButtonLink } from '@/components/ui/button-link';
import { LEGAL_CONTACT } from '@/constants/legal';
import { formatMoney } from '@/utils/money';
import { featureLines, limitLines, type PublicPlan } from './marketing-logic';
import { TableFour } from './table-four';

const WHATSAPP_LINK = whatsappLink(LEGAL_CONTACT, 'Bonjour, je voudrais des renseignements sur TABILO pour mon établissement.');
const SECTION_TITLE = 'text-3xl leading-tight font-semibold tracking-tight text-balance text-ink sm:text-4xl';
const INLINE_LINK = 'inline-flex min-h-11 items-center font-medium underline underline-offset-4';

const PROBLEMS = ['Le client lève la main, personne ne le voit.', 'Les commandes se mélangent entre la salle et la cuisine.', 'À la fermeture, la caisse ne colle pas.'];

const SETUP = [
  { title: 'Créez vos tables.', screen: tables, alt: 'La page Tables : une table occupée sur six, cinq libres' },
  { title: 'Ajoutez vos plats.', screen: menus, alt: 'La page Menus : garba et alloco poulet, avec photo et prix' },
  { title: 'Imprimez vos QR.', screen: qr, alt: 'La page d’impression : six tables, en chevalet plié' },
];

const QUESTIONS = [
  { question: 'Mes clients doivent-ils installer une application ?', answer: 'Non. Ils scannent le QR de la table, sans application ni compte.' },
  { question: 'Comment mes clients paient-ils ?', answer: 'Comme aujourd’hui, auprès de votre équipe. TABILO note ce qui est réglé ; l’argent ne passe pas par lui.' },
  { question: 'Faut-il Internet ?', answer: 'Oui, pour vos clients et pour votre équipe. Une connexion de téléphone suffit.' },
  {
    question: 'Que se passe-t-il après l’essai ?',
    answer: 'Vous choisissez une formule. Sans paiement, le service continue 7 jours, puis s’arrête. Vos données ne sont pas effacées.',
  },
  { question: 'Et si je ne suis pas à l’aise avec l’installation ?', answer: 'Écrivez-nous sur WhatsApp.' },
];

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
        <p className="text-sm text-ink-2">Essai gratuit de 3 jours</p>
      </div>
      <div className="flex min-h-14 items-center max-sm:w-full max-sm:justify-center">
        <WhatsAppLink>Écrire sur WhatsApp</WhatsAppLink>
      </div>
    </div>
  );
}

function Hero() {
  return (
    <section className="mx-auto grid max-w-5xl grid-cols-1 items-center gap-10 px-5 pt-8 lg:grid-cols-[1.1fr_1fr] lg:pt-14">
      <div className="lg:pb-14">
        <h1 className="text-4xl leading-[1.05] font-semibold tracking-tight text-balance text-ink sm:text-5xl lg:text-6xl">
          Vos clients commandent depuis leur table. Vous gardez la main sur la salle.
        </h1>
        <p className="mt-4 text-lg text-ink-2">Pour les maquis, restaurants, bars, cafés et glaciers.</p>
        <div className="mt-6">
          <Actions />
        </div>
      </div>
      <div className="relative mx-auto h-96 w-full max-w-sm overflow-hidden sm:h-120">
        <Image
          src={carteClient}
          alt="La carte du restaurant sur le téléphone du client, avec la photo et le prix de chaque plat"
          unoptimized
          priority
          className="absolute top-0 right-2 w-56 rounded-4xl border-8 border-ink sm:w-72"
        />
        <div className="absolute bottom-8 left-2 w-40 sm:w-48">
          {/* eslint-disable-next-line @next/next/no-img-element -- SVG produit par /qr-exemple */}
          <img src="/qr-exemple" alt="Le chevalet QR posé sur la table 4" width={1000} height={1240} className="h-auto w-full -rotate-3 rounded-2xl shadow-(--shadow-pop)" />
          <span aria-hidden className="absolute -top-2 -right-2 size-6 animate-marketing-drop rounded-full bg-brand" />
        </div>
      </div>
    </section>
  );
}

function Problem() {
  return (
    <section aria-labelledby="probleme-titre" className="bg-ink text-white">
      <div className="mx-auto grid max-w-5xl grid-cols-1 gap-8 px-5 py-16 lg:grid-cols-2 lg:gap-16 lg:py-24">
        <h2 id="probleme-titre" className="text-4xl leading-[1.05] font-semibold tracking-tight text-balance sm:text-5xl">
          Vendredi soir, la salle est pleine.
        </h2>
        <ul className="divide-y divide-white/20 text-xl">
          {PROBLEMS.map((problem) => (
            <li key={problem} className="py-4 first:pt-0 last:pb-0">
              {problem}
            </li>
          ))}
        </ul>
      </div>
    </section>
  );
}

function Setup() {
  return (
    <section aria-labelledby="mise-en-route-titre" className="bg-surface">
      <div className="mx-auto max-w-5xl px-5 py-16 lg:py-24">
        <h2 id="mise-en-route-titre" className="sr-only">
          Mise en route
        </h2>
        <ol className="grid grid-cols-1 gap-12 sm:grid-cols-3 sm:gap-6">
          {SETUP.map(({ title, screen, alt }) => (
            <li key={title}>
              <h3 className="text-2xl font-semibold tracking-tight text-ink">{title}</h3>
              <Image src={screen} alt={alt} unoptimized className="mt-4 w-full rounded-2xl ring-1 ring-line" />
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Plan({ plan, previous }: { plan: PublicPlan; previous: PublicPlan | undefined }) {
  const features = featureLines(plan, previous);
  return (
    <li className="rounded-(--radius-card) bg-surface p-6 ring-1 ring-line">
      <h3 className="text-lg font-semibold text-ink">{plan.name}</h3>
      <p className="mt-1 text-ink-2">
        <span className="tabular text-3xl font-semibold tracking-tight whitespace-nowrap text-ink">{formatMoney(plan.monthlyPriceMinor, 'XOF')}</span> par mois
      </p>
      <ul className="mt-4 flex flex-col gap-1.5 font-medium text-ink">
        {limitLines(plan).map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      {features.length > 0 && (
        <ul className="mt-4 flex flex-col gap-1.5 border-t border-line pt-4 text-ink-2">
          {features.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      )}
    </li>
  );
}

function Plans({ plans }: { plans: PublicPlan[] }) {
  return (
    <section id="prix" aria-labelledby="prix-titre" className="mx-auto max-w-5xl scroll-mt-20 px-5 py-16 lg:py-24">
      <h2 id="prix-titre" className={SECTION_TITLE}>
        Un prix par mois, selon votre salle.
      </h2>
      {plans.length === 0 ? (
        <div className="mt-4">
          <WhatsAppLink>Demander les prix sur WhatsApp</WhatsAppLink>
        </div>
      ) : (
        <>
          <p className="mt-3 max-w-xl text-lg text-ink-2">Chaque formule comprend la commande par QR, l’écran du serveur et le suivi de la caisse.</p>
          <ul className="mt-8 grid grid-cols-1 items-start gap-4 md:grid-cols-3">
            {plans.map((plan, index) => (
              <Plan key={plan.name} plan={plan} previous={plans[index - 1]} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}

function Questions() {
  return (
    <section aria-labelledby="questions-titre" className="mx-auto max-w-3xl px-5 pb-16 lg:pb-24">
      <h2 id="questions-titre" className={SECTION_TITLE}>
        Avant de commencer
      </h2>
      <div className="mt-6 divide-y divide-line border-y border-line">
        {QUESTIONS.map(({ question, answer }) => (
          <details key={question} className="group">
            <summary className="flex min-h-14 cursor-pointer list-none items-center justify-between gap-4 py-3 text-lg font-medium text-ink [&::-webkit-details-marker]:hidden">
              {question}
              <ChevronDown className="size-5 shrink-0 text-ink-3 transition-transform duration-(--duree-micro) group-open:rotate-180" aria-hidden />
            </summary>
            <p className="max-w-xl pb-5 text-lg text-ink-2">{answer}</p>
          </details>
        ))}
      </div>
    </section>
  );
}

function Footer() {
  return (
    <footer className="border-t border-line">
      <div className="mx-auto flex max-w-5xl flex-col gap-3 px-5 py-8 text-sm text-ink-2">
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

export function MarketingPage({ plans }: { plans: PublicPlan[] }) {
  return (
    <div data-espace="gestion">
      <header className="sticky top-0 z-10 border-b border-line bg-paper">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-5">
          <Brand className="text-lg" />
          <Link href="/login" className={`${INLINE_LINK} text-ink`}>
            Se connecter
          </Link>
        </div>
      </header>
      <main>
        <Hero />
        <Problem />
        <TableFour />
        <Setup />
        <Plans plans={plans} />
        <Questions />
        <section aria-labelledby="fin-titre" className="bg-brand-soft">
          <div className="mx-auto max-w-5xl px-5 py-16 lg:py-24">
            <h2 id="fin-titre" className="mb-8 text-4xl leading-[1.05] font-semibold tracking-tight text-balance text-ink sm:text-5xl">
              Ce soir, commencez par une table.
            </h2>
            <Actions />
          </div>
        </section>
      </main>
      <Footer />
    </div>
  );
}
