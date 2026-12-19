'use client';

import { useMutation } from '@tanstack/react-query';
import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { Button, FormError, Input, PageHeader } from '@/components/ui';
import { changePasswordSchema, fieldErrors, PASSWORD_MIN_LENGTH, profileSchema, type Me } from '@/contracts';
import { authApi } from '@/services/api';
import { restoreSession } from '@/services/auth/session';
import { errorMessage } from '@/services/http';
import { useAuthStore, useMembership } from '@/stores/auth.store';
import { toast } from '@/stores/toast.store';
import { formatPhone } from '@/utils/phone';

export function AccountPage() {
  const router = useRouter();
  const me = useAuthStore((state) => state.me);
  const membership = useMembership();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const forced = me?.mustChangePassword ?? false;
  const change = useMutation({
    mutationFn: authApi.changePassword,
    onSuccess: async () => {
      toast.success('Mot de passe modifié', 'Vos autres sessions ont été déconnectées.');
      await restoreSession();
      if (forced) router.replace('/app');
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const parsed = changePasswordSchema.safeParse(Object.fromEntries(new FormData(form)));
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    change.mutate(parsed.data, { onSuccess: () => form.reset() });
  }

  if (!me) return null;
  return (
    <>
      <PageHeader title="Mon compte" description={`${me.firstName} ${me.lastName} · ${me.email}${membership ? ` · ${membership.role.name}` : ''}`} />
      {/* Les écritures sont bloquées par l'API tant que le mot de passe imposé n'est pas remplacé. */}
      {!forced && <PhoneForm me={me} />}
      <section className="max-w-sm">
        <h2 className="text-[15px] font-semibold text-ink">{forced ? 'Choisissez votre mot de passe' : 'Changer de mot de passe'}</h2>
        {forced && (
          <p role="status" className="mt-2 rounded-lg bg-wait px-3 py-2 text-sm text-wait-ink">
            Votre mot de passe a été défini par un responsable. Remplacez-le pour accéder à votre espace.
          </p>
        )}
        <form onSubmit={submit} noValidate className="mt-4 flex flex-col gap-4">
          <Input label="Mot de passe actuel" name="currentPassword" type="password" autoComplete="current-password" error={errors.currentPassword} />
          <Input label="Nouveau mot de passe" name="newPassword" type="password" autoComplete="new-password" error={errors.newPassword} hint={`${PASSWORD_MIN_LENGTH} caractères au minimum.`} />
          <FormError message={change.isError ? errorMessage(change.error) : null} />
          <div>
            <Button type="submit" loading={change.isPending}>
              Enregistrer
            </Button>
          </div>
        </form>
      </section>
    </>
  );
}

function PhoneForm({ me }: { me: Me }) {
  const setSession = useAuthStore((state) => state.setSession);
  const [error, setError] = useState<string | undefined>();
  const save = useMutation({
    mutationFn: authApi.updateProfile,
    onSuccess: (updated) => {
      setSession(updated);
      toast.success('Téléphone enregistré');
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = profileSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if (!parsed.success) return setError(fieldErrors(parsed.error).phone);
    setError(undefined);
    save.mutate(parsed.data);
  }

  return (
    <form key={me.phone} onSubmit={submit} noValidate className="mb-10 flex max-w-sm flex-col gap-4">
      <Input label="Téléphone" name="phone" type="tel" autoComplete="tel" defaultValue={me.phone ? formatPhone(me.phone) : ''} error={error} />
      <FormError message={save.isError ? errorMessage(save.error) : null} />
      <div>
        <Button type="submit" loading={save.isPending}>
          Enregistrer
        </Button>
      </div>
    </form>
  );
}
