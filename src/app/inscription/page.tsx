'use client';

import { Mail } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { AuthLayout, authLinkClass } from '@/components/layouts/auth-layout';
import { Button, FormError, Input } from '@/components/ui';
import { fieldErrors, PASSWORD_MIN_LENGTH, registerSchema } from '@/contracts';
import { authApi } from '@/services/api';
import { restoreSession } from '@/services/auth/session';
import { errorMessage } from '@/services/http';
import { PasswordInput } from '@/components/pages/auth/password-input';
import { ReferralCodeField } from '@/components/pages/auth/referral-code-field';
import { forgetLink, type ReferralEntry } from '@/utils/referral';

const establishmentStepSchema = registerSchema.pick({ organizationName: true, establishmentName: true });

type SignupKind = 'restaurant' | 'evenement';

const KINDS: Record<SignupKind, { choice: string; title: string; subtitle: string; firstStep: string; organizationLabel: string; nameLabel: string; home: string }> = {
  restaurant: {
    choice: 'Mon restaurant',
    title: 'Créer mon établissement',
    subtitle: 'Quelques informations, puis vous ajoutez vos tables.',
    firstStep: 'Établissement',
    organizationLabel: 'Entreprise',
    nameLabel: 'Nom de l’établissement',
    // Spec 006, R12 : le nouveau propriétaire crée sa salle depuis « Tables ».
    home: '/app/tables',
  },
  evenement: {
    choice: 'Un événement',
    title: 'Préparer mon événement',
    subtitle: 'Quelques informations, puis vous choisissez votre pass.',
    firstStep: 'Événement',
    organizationLabel: 'Organisateur',
    nameLabel: 'Nom de l’événement',
    home: '/app/evenement',
  },
};

export default function RegisterPage() {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [step, setStep] = useState<1 | 2>(1);
  const [kind, setKind] = useState<SignupKind>('restaurant');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [referral, setReferral] = useState<ReferralEntry | null>(null);

  const texts = KINDS[kind];
  const steps = [
    { number: 1, title: texts.firstStep },
    { number: 2, title: 'Responsable' },
  ];

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get('type') === 'evenement') setKind('evenement');
  }, []);

  useEffect(() => {
    const firstField = step === 1 ? 'organizationName' : 'firstName';
    (formRef.current?.elements.namedItem(firstField) as HTMLInputElement | null)?.focus();
  }, [step]);

  function goToResponsibleStep(values: Record<string, FormDataEntryValue>) {
    const parsed = establishmentStepSchema.safeParse(values);
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    setStep(2);
  }

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const values = Object.fromEntries(form);
    if (step === 1) return goToResponsibleStep(values);

    const parsed = registerSchema.safeParse(values);
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    // Spec 041, R2 : conditions et politique acceptées.
    if (form.get('acceptTerms') !== 'on') return setErrors({ acceptTerms: 'Acceptez les conditions pour créer votre compte.' });
    setErrors({});
    setFormError(null);
    setSubmitting(true);
    try {
      // Fuseau du navigateur : celui de l'établissement dans la quasi-totalité des cas, modifiable ensuite.
      const timezone = Intl.DateTimeFormat().resolvedOptions().timeZone;
      await authApi.register({ ...parsed.data, timezone, acceptTerms: true, ...(referral ?? {}) });
      forgetLink();
      if (!(await restoreSession())) throw new Error('session');
      router.replace(texts.home);
    } catch (error) {
      setFormError(errorMessage(error));
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title={texts.title}
      subtitle={texts.subtitle}
      footer={
        <>
          Déjà inscrit ?{' '}
          <Link href="/login" className={authLinkClass}>
            Se connecter
          </Link>
        </>
      }
    >
      <form ref={formRef} onSubmit={onSubmit} noValidate className="flex flex-col gap-4">
        <ol aria-label="Progression" className="mb-2 flex items-center gap-3">
          {steps.map(({ number, title }) => {
            const reached = step >= number;
            return (
              <li key={number} aria-current={step === number ? 'step' : undefined} className="flex flex-1 items-center gap-3 last:flex-none">
                <span className={`flex items-center gap-2 text-[13px] font-medium ${reached ? 'text-ink' : 'text-ink-3'}`}>
                  <span
                    className={`flex size-7 shrink-0 items-center justify-center rounded-full text-[13px] font-semibold ${reached ? 'bg-brand-fill text-white' : 'text-brand ring-1 ring-inset ring-brand'}`}
                  >
                    {number}
                  </span>
                  {title}
                </span>
                {number < steps.length && <span aria-hidden className={`h-0.5 flex-1 rounded-full ${step > number ? 'bg-ink' : 'bg-line'}`} />}
              </li>
            );
          })}
        </ol>

        <div className={step === 1 ? 'flex flex-col gap-4' : 'hidden'}>
          <fieldset className="grid grid-cols-2 gap-1 rounded-xl bg-sunken p-1">
            <legend className="sr-only">Pour quoi créez-vous un compte ?</legend>
            {(Object.keys(KINDS) as SignupKind[]).map((option) => (
              <label
                key={option}
                className="relative flex h-12 cursor-pointer items-center justify-center rounded-lg px-2 text-sm font-medium text-ink-2 has-checked:bg-surface has-checked:text-ink has-checked:shadow-sm has-focus-visible:outline-2 has-focus-visible:outline-brand"
              >
                <input type="radio" name="kind" value={option} checked={kind === option} onChange={() => setKind(option)} className="absolute inset-0 size-full cursor-pointer opacity-0" />
                {KINDS[option].choice}
              </label>
            ))}
          </fieldset>
          <Input label={texts.organizationLabel} name="organizationName" autoComplete="organization" error={errors.organizationName} />
          <Input label={texts.nameLabel} name="establishmentName" error={errors.establishmentName} hint="Affiché à vos clients après le scan." />
          <div className={kind === 'evenement' ? 'hidden' : undefined}>
            <ReferralCodeField onChange={setReferral} />
          </div>
          <Button type="submit" size="lg" className="mt-1">
            Suivant
          </Button>
        </div>

        <div className={step === 2 ? 'flex flex-col gap-4' : 'hidden'}>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Prénom" name="firstName" autoComplete="given-name" error={errors.firstName} />
            <Input label="Nom" name="lastName" autoComplete="family-name" error={errors.lastName} />
          </div>
          <Input label="Téléphone" name="phone" type="tel" autoComplete="tel" error={errors.phone} hint="Un seul essai gratuit par numéro." />
          <Input icon={Mail} label="Adresse e-mail" name="email" type="email" autoComplete="username" inputMode="email" error={errors.email} />
          <PasswordInput
            label="Mot de passe"
            name="password"
            autoComplete="new-password"
            error={errors.password}
            hint={`${PASSWORD_MIN_LENGTH} caractères au minimum.`}
          />
          <label className="flex items-start gap-2.5 text-[14px] text-ink-2">
            <input type="checkbox" name="acceptTerms" className="mt-1 size-4" />
            <span>
              J’accepte les{' '}
              <Link href="/cgu" target="_blank" className="font-medium text-ink underline underline-offset-4">
                conditions d’utilisation
              </Link>{' '}
              et la{' '}
              <Link href="/confidentialite" target="_blank" className="font-medium text-ink underline underline-offset-4">
                politique de confidentialité
              </Link>
              .
            </span>
          </label>
          {errors.acceptTerms && (
            <p role="alert" className="-mt-2 text-[13px] text-late">
              {errors.acceptTerms}
            </p>
          )}
          <FormError message={formError} />
          <div className="mt-1 grid grid-cols-[auto_1fr] gap-3">
            <Button variant="secondary" size="lg" disabled={submitting} onClick={() => setStep(1)}>
              Retour
            </Button>
            <Button type="submit" size="lg" loading={submitting}>
              Créer mon compte
            </Button>
          </div>
        </div>
      </form>
    </AuthLayout>
  );
}
