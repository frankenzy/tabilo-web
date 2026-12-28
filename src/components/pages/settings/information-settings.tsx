'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState, type FormEvent } from 'react';
import { Button, FormError, Input, Select } from '@/components/ui';
import { CURRENCIES, establishmentInformationSchema, fieldErrors, type Establishment } from '@/contracts';
import { estKey, useEstablishmentId } from '@/hooks/use-establishment';
import { establishmentApi } from '@/services/api';
import { restoreSession } from '@/services/auth/session';
import { errorMessage } from '@/services/http';
import { toast } from '@/stores/toast.store';
import { useUnsaved } from './unsaved';

export function InformationSettings({ data }: { data: Establishment }) {
  const establishmentId = useEstablishmentId();
  const queryClient = useQueryClient();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [edited, setEdited] = useState(false);
  useUnsaved(edited);
  const save = useMutation({
    mutationFn: (body: Partial<Establishment>) => establishmentApi.update(establishmentId, body),
    onSuccess: (updated) => {
      queryClient.setQueryData(estKey(establishmentId, 'establishment'), updated);
      setEdited(false);
      toast.success('Paramètres enregistrés');
      void restoreSession(); // le nom et le fuseau affichés viennent du profil
    },
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = establishmentInformationSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    const { address, phone, ...rest } = parsed.data;
    save.mutate({ ...rest, address: address || undefined, phone: phone || undefined });
  }
  const timezones = typeof Intl.supportedValuesOf === 'function' ? Intl.supportedValuesOf('timeZone') : [data.timezone];

  return (
    <form onSubmit={submit} onChange={() => setEdited(true)} noValidate className="flex max-w-xl flex-col gap-4">
      <Input label="Nom de l’établissement" name="name" defaultValue={data.name} error={errors.name} hint="Affiché à vos clients." />
      <Select label="Fuseau horaire" name="timezone" defaultValue={data.timezone} hint="Sert à afficher les heures et à calculer « aujourd’hui ».">
        {timezones.map((zone) => (
          <option key={zone} value={zone}>
            {zone}
          </option>
        ))}
      </Select>
      <Select label="Devise" name="currency" defaultValue={data.currency} error={errors.currency} hint="Devise des prix de la carte et des montants des commandes.">
        {CURRENCIES.map((code) => (
          <option key={code} value={code}>
            {code} — {currencyName(code)}
          </option>
        ))}
      </Select>
      <Input label="Adresse" name="address" defaultValue={data.address ?? ''} error={errors.address} />
      <Input label="Téléphone" name="phone" type="tel" defaultValue={data.phone ?? ''} error={errors.phone} />
      <FormError message={save.isError ? errorMessage(save.error) : null} />
      <div>
        <Button type="submit" loading={save.isPending}>
          Enregistrer
        </Button>
      </div>
    </form>
  );
}

function currencyName(code: string): string {
  try {
    return new Intl.DisplayNames(['fr'], { type: 'currency' }).of(code) ?? code;
  } catch {
    return code;
  }
}
