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
const STEPS = [
  { number: 1, title: 'Établissement' },
  { number: 2, title: 'Responsable' },
] as const;

export default function RegisterPage() {
  const router = useRouter();
  const formRef = useRef<HTMLFormElement>(null);
  const [step, setStep] = useState<1 | 2>(1);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [formError, setFormError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [referral, setReferral] = useState<ReferralEntry | null>(null);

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
      // Spec 006, R12 : le nouveau propriétaire crée sa salle depuis « Tables ».
      router.replace('/app/tables');
    } catch (error) {
      setFormError(errorMessage(error));
      setSubmitting(false);
    }
  }

  return (
    <AuthLayout
      title="Créer mon établissement"
      subtitle="Quelques informations, puis vous ajoutez vos tables."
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
          {STEPS.map(({ number, title }) => {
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
                {number < STEPS.length && <span aria-hidden className={`h-0.5 flex-1 rounded-full ${step > number ? 'bg-ink' : 'bg-line'}`} />}
              </li>
            );
          })}
        </ol>

        <div className={step === 1 ? 'flex flex-col gap-4' : 'hidden'}>
          <Input label="Entreprise" name="organizationName" autoComplete="organization" error={errors.organizationName} />
          <Input label="Nom de l’établissement" name="establishmentName" error={errors.establishmentName} hint="Affiché à vos clients après le scan." />
          <ReferralCodeField onChange={setReferral} />
          <Button type="submit" size="lg" className="mt-1">
            Suivant
          </Button>
        </div>

        <div className={step === 2 ? 'flex flex-col gap-4' : 'hidden'}>
          <div className="grid grid-cols-2 gap-3">
            <Input label="Prénom" name="firstName" autoComplete="given-name" error={errors.firstName} />
            <Input label="Nom" name="lastName" autoComplete="family-name" error={errors.lastName} />
          </div>
          <Input label="Téléphone" name="phone" type="tel" autoComplete="tel" error={errors.phone} />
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
