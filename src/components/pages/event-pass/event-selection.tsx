'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Button, Card, Checkbox, FormError } from '@/components/ui';
import type { EventSelection } from '@/contracts';
import { estKey, useEstablishmentId } from '@/hooks/use-establishment';
import { eventPassApi } from '@/services/api';
import { errorMessage } from '@/services/http';
import { toast } from '@/stores/toast.store';

const keptIds = (items: { id: string; kept: boolean }[]) => items.filter((item) => item.kept).map((item) => item.id);
const toggled = (ids: string[], id: string) => (ids.includes(id) ? ids.filter((other) => other !== id) : [...ids, id]);

/** Spec 069, R10 : affiché seulement quand l'établissement dépasse les limites du pass. */
export function EventSelectionCard({ selection }: { selection: EventSelection }) {
  const establishmentId = useEstablishmentId();
  const queryClient = useQueryClient();
  const [tableIds, setTableIds] = useState(() => keptIds(selection.tables));
  const [userIds, setUserIds] = useState(() => keptIds(selection.staff));
  const save = useMutation({
    mutationFn: () => eventPassApi.select(establishmentId, { tableIds, userIds }),
    onSuccess: (overview) => {
      queryClient.setQueryData(estKey(establishmentId, 'event-pass'), overview);
      toast.success('Choix enregistré');
    },
  });

  const tooManyTables = selection.tables.length > selection.maxTables;
  const tooManyStaff = selection.staff.length > selection.maxStaff;
  if (!tooManyTables && !tooManyStaff) return null;
  const tablesReady = !tooManyTables || tableIds.length === selection.maxTables;
  const staffReady = !tooManyStaff || userIds.length === selection.maxStaff;

  return (
    <Card title="Qui et quoi garder pendant l’événement">
      <p className="text-sm text-ink-2">Votre pass est plus petit que votre salle. Rien n’est supprimé : le reste attend votre prochain pass.</p>
      {tooManyTables && (
        <fieldset className="mt-5">
          <Counter label="Tables" count={tableIds.length} max={selection.maxTables} />
          <div className="mt-2 grid max-h-80 grid-cols-2 gap-x-4 overflow-y-auto sm:grid-cols-3">
            {selection.tables.map((table) => (
              <Checkbox key={table.id} label={table.label} hint={table.area} checked={tableIds.includes(table.id)} onChange={() => setTableIds(toggled(tableIds, table.id))} />
            ))}
          </div>
        </fieldset>
      )}
      {tooManyStaff && (
        <fieldset className="mt-5">
          <Counter label="Équipe" count={userIds.length} max={selection.maxStaff} />
          <div className="mt-2 grid max-h-80 gap-x-4 overflow-y-auto sm:grid-cols-2">
            {selection.staff.map((member) => (
              <Checkbox
                key={member.id}
                label={member.name}
                hint={member.role}
                disabled={member.isOwner}
                checked={userIds.includes(member.id)}
                onChange={() => setUserIds(toggled(userIds, member.id))}
              />
            ))}
          </div>
        </fieldset>
      )}
      <div className="mt-5 flex flex-col gap-3">
        <FormError message={save.error && errorMessage(save.error)} />
        <Button className="self-start" disabled={!tablesReady || !staffReady} loading={save.isPending} onClick={() => save.mutate()}>
          Enregistrer mon choix
        </Button>
      </div>
    </Card>
  );
}

function Counter({ label, count, max }: { label: string; count: number; max: number }) {
  return (
    <legend className="text-sm font-medium text-ink">
      {label}{' '}
      <span className={`tabular ${count === max ? 'text-done' : 'text-late'}`}>
        {count} sur {max}
      </span>
    </legend>
  );
}
