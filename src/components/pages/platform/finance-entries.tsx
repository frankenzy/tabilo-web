'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Camera, Paperclip, Plus, Repeat } from 'lucide-react';
import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { Badge, Button, Dialog, DialogActions, EmptyState, ErrorState, FilterSelect, FormError, Input, Select, Spinner, Textarea } from '@/components/ui';
import {
  fieldErrors, financeEntrySchema, financeReasonSchema, financeRecurringSchema,
  type FinanceCategory, type FinanceEntry, type FinanceEntryKind, type FinanceProposal, type PaymentMethod,
} from '@/contracts';
import { cn } from '@/lib/utils';
import { financeApi } from '@/services/api/platform';
import { errorMessage } from '@/services/http';
import { toast } from '@/stores/toast.store';
import { ImageError, shrinkImage } from '@/utils/image';
import {
  ACCOUNT_LABELS, ACCOUNTS, ATTACHMENT_ACCEPT, attachmentProblem, base64ToBlob, CATEGORIES_OF, CATEGORY_LABELS, dayLabel, defaultDate, FINANCE_KEY, money, periodKey,
  today,
  type Period,
} from './finance-logic';
import { Panel } from './platform-ui';

/** Les montants changent partout (vue d'ensemble, caisses, listes) : on relit toute la finance. */
function useRefreshFinance() {
  const queryClient = useQueryClient();
  return () => queryClient.invalidateQueries({ queryKey: FINANCE_KEY });
}

type EntryForm =
  | { mode: 'create'; kind: FinanceEntryKind }
  | { mode: 'confirm'; proposal: FinanceProposal }
  | { mode: 'edit'; entry: FinanceEntry };

/** P2, P3, P8 : les dépenses de la période, les charges récurrentes à confirmer, les filtres. */
export function ExpensesTab({ period }: { period: Period }) {
  const [account, setAccount] = useState<PaymentMethod | ''>('');
  const [category, setCategory] = useState<FinanceCategory | ''>('');
  const [form, setForm] = useState<EntryForm | null>(null);
  const [opened, setOpened] = useState<FinanceEntry | null>(null);
  const [recurringOpen, setRecurringOpen] = useState(false);
  const query = useQuery({
    queryKey: [...FINANCE_KEY, 'entries', 'expense', periodKey(period), account, category],
    queryFn: () => financeApi.entries({ period: periodKey(period), kind: 'expense', account: account || undefined, category: category || undefined }),
  });

  return (
    <>
      {query.data && query.data.pending.length > 0 && <Proposals proposals={query.data.pending} onConfirm={(proposal) => setForm({ mode: 'confirm', proposal })} />}
      <Panel
        title="Dépenses"
        aside={query.data && <span className="tabular">{money(query.data.totalMinor)}</span>}
      >
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => setForm({ mode: 'create', kind: 'expense' })}>
            <Plus className="size-4" aria-hidden />
            Nouvelle dépense
          </Button>
          <Button size="sm" variant="secondary" onClick={() => setRecurringOpen(true)}>
            <Repeat className="size-4" aria-hidden />
            Charges récurrentes
          </Button>
          <span className="flex-1" />
          <FilterSelect label="Caisse" value={account} onChange={(event) => setAccount(event.target.value as PaymentMethod | '')}>
            <option value="">Toutes les caisses</option>
            {ACCOUNTS.map((value) => (
              <option key={value} value={value}>{ACCOUNT_LABELS[value]}</option>
            ))}
          </FilterSelect>
          <FilterSelect label="Catégorie" value={category} onChange={(event) => setCategory(event.target.value as FinanceCategory | '')}>
            <option value="">Toutes les catégories</option>
            {CATEGORIES_OF.expense.map((value) => (
              <option key={value} value={value}>{CATEGORY_LABELS[value]}</option>
            ))}
          </FilterSelect>
        </div>
        {query.isPending ? (
          <Spinner />
        ) : query.isError ? (
          <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
        ) : query.data.items.length === 0 ? (
          <EmptyState title="Aucune dépense" description={account || category ? 'Aucune dépense ne correspond à ces filtres.' : 'Rien n’est enregistré sur cette période.'} />
        ) : (
          <EntryList entries={query.data.items} onOpen={setOpened} />
        )}
      </Panel>
      {form && <EntryDialog form={form} period={period} onClose={() => setForm(null)} />}
      {opened && <EntryDetail entry={opened} onClose={() => setOpened(null)} onEdit={(entry) => { setOpened(null); setForm({ mode: 'edit', entry }); }} />}
      {recurringOpen && <RecurringDialog onClose={() => setRecurringOpen(false)} />}
    </>
  );
}

/** R10 : une charge proposée ne compte pas tant qu'elle n'est pas confirmée. */
function Proposals({ proposals, onConfirm }: { proposals: FinanceProposal[]; onConfirm: (proposal: FinanceProposal) => void }) {
  const refresh = useRefreshFinance();
  const skip = useMutation({
    mutationFn: (proposal: FinanceProposal) => financeApi.skipRecurring(proposal.recurringId, proposal.month),
    onSuccess: () => void refresh(),
    onError: (error) => toast.error('Impossible d’ignorer', errorMessage(error)),
  });
  return (
    <Panel title={`À confirmer · ${proposals.length}`} className="ring-call/40">
      <ul className="-mx-2">
        {proposals.map((proposal) => (
          <li key={`${proposal.recurringId}-${proposal.month}`} className="flex flex-wrap items-center gap-x-3 gap-y-2 rounded-xl px-2 py-2.5">
            <span className="min-w-0 flex-1">
              <span className="block truncate text-[14px] font-medium text-ink">{proposal.label}</span>
              <span className="block truncate text-[13px] text-ink-3">
                Prévue le {dayLabel(proposal.dueDate)} · {ACCOUNT_LABELS[proposal.account]}
              </span>
            </span>
            <span className="tabular text-[14px] font-semibold text-ink">{money(proposal.amountMinor)}</span>
            <span className="flex gap-2">
              <Button size="sm" variant="secondary" loading={skip.isPending && skip.variables === proposal} onClick={() => skip.mutate(proposal)}>
                Ignorer ce mois
              </Button>
              <Button size="sm" onClick={() => onConfirm(proposal)}>Confirmer</Button>
            </span>
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** R15, R6 bis : abonnements et autres entrées de la période, du plus récent au plus ancien. */
export function IncomeTab({ period }: { period: Period }) {
  const [account, setAccount] = useState<PaymentMethod | ''>('');
  const [form, setForm] = useState<EntryForm | null>(null);
  const [opened, setOpened] = useState<FinanceEntry | null>(null);
  const filter = { period: periodKey(period), account: account || undefined };
  const payments = useQuery({ queryKey: [...FINANCE_KEY, 'payments', filter], queryFn: () => financeApi.payments(filter) });
  const incomes = useQuery({ queryKey: [...FINANCE_KEY, 'entries', 'income', filter], queryFn: () => financeApi.entries({ ...filter, kind: 'income' }) });

  const failed = payments.error ?? incomes.error;
  return (
    <>
      <Panel title="Encaissements" aside={payments.data && incomes.data && <span className="tabular">{money(payments.data.totalMinor + incomes.data.totalMinor)}</span>}>
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => setForm({ mode: 'create', kind: 'income' })}>
            <Plus className="size-4" aria-hidden />
            Autre entrée
          </Button>
          <span className="flex-1" />
          <FilterSelect label="Caisse" value={account} onChange={(event) => setAccount(event.target.value as PaymentMethod | '')}>
            <option value="">Toutes les caisses</option>
            {ACCOUNTS.map((value) => (
              <option key={value} value={value}>{ACCOUNT_LABELS[value]}</option>
            ))}
          </FilterSelect>
        </div>
        {failed ? (
          <ErrorState message={errorMessage(failed)} onRetry={() => { void payments.refetch(); void incomes.refetch(); }} />
        ) : !payments.data || !incomes.data ? (
          <Spinner />
        ) : payments.data.items.length + incomes.data.items.length === 0 ? (
          <EmptyState title="Aucun encaissement" description="Rien n’est entré sur cette période." />
        ) : (
          <ul className="-mx-2 divide-y divide-line/60">
            {[
              ...payments.data.items.map((payment) => ({ date: payment.createdAt, key: payment.id, node: (
                <Link href={`/plateforme/comptes/${payment.tenantId}`} className="flex items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-paper">
                  <Line
                    title={payment.tenantName}
                    detail={`Abonnement · reçu ${payment.number} · ${dayLabel(payment.createdAt)} · ${ACCOUNT_LABELS[payment.account]}`}
                    amountMinor={payment.amountMinor}
                    cancelled={payment.cancelledAt ? payment.cancelReason : undefined}
                  />
                </Link>
              ) })),
              ...incomes.data.items.map((entry) => ({ date: entry.date, key: entry.id, node: <EntryRow entry={entry} onOpen={setOpened} /> })),
            ]
              .sort((a, b) => b.date.localeCompare(a.date))
              .map((row) => <li key={row.key}>{row.node}</li>)}
          </ul>
        )}
      </Panel>
      {form && <EntryDialog form={form} period={period} onClose={() => setForm(null)} />}
      {opened && <EntryDetail entry={opened} onClose={() => setOpened(null)} onEdit={(entry) => { setOpened(null); setForm({ mode: 'edit', entry }); }} />}
    </>
  );
}

function EntryList({ entries, onOpen }: { entries: FinanceEntry[]; onOpen: (entry: FinanceEntry) => void }) {
  return (
    <ul className="-mx-2 divide-y divide-line/60">
      {entries.map((entry) => (
        <li key={entry.id}>
          <EntryRow entry={entry} onOpen={onOpen} />
        </li>
      ))}
    </ul>
  );
}

function EntryRow({ entry, onOpen }: { entry: FinanceEntry; onOpen: (entry: FinanceEntry) => void }) {
  return (
    <button type="button" onClick={() => onOpen(entry)} className="flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left transition-colors hover:bg-paper">
      <Line
        title={entry.label}
        detail={[CATEGORY_LABELS[entry.category], dayLabel(entry.date), ACCOUNT_LABELS[entry.account], entry.supplier].filter(Boolean).join(' · ')}
        amountMinor={entry.amountMinor}
        cancelled={entry.cancelledAt ? entry.cancelReason : undefined}
        attachment={Boolean(entry.attachment)}
      />
    </button>
  );
}

/** R8 : une ligne annulée reste lisible, barrée, avec son motif. */
function Line({ title, detail, amountMinor, cancelled, attachment }: { title: string; detail: string; amountMinor: number; cancelled?: string | null; attachment?: boolean }) {
  const isCancelled = cancelled !== undefined;
  return (
    <>
      <span className="min-w-0 flex-1">
        <span className={cn('flex items-center gap-1.5 text-[14px] font-medium text-ink', isCancelled && 'text-ink-3 line-through')}>
          <span className="truncate">{title}</span>
          {attachment && <Paperclip className="size-3.5 shrink-0 text-ink-3" aria-label="Justificatif joint" />}
        </span>
        <span className="block truncate text-[13px] text-ink-3">{isCancelled ? `Annulé : ${cancelled ?? ''}` : detail}</span>
      </span>
      <span className={cn('tabular shrink-0 text-[14px] font-semibold', isCancelled ? 'text-ink-3 line-through' : 'text-ink')}>{money(amountMinor)}</span>
    </>
  );
}

/** P8, R7, R8 : le détail d'une ligne, son justificatif, sa correction ou son annulation. */
function EntryDetail({ entry, onClose, onEdit }: { entry: FinanceEntry; onClose: () => void; onEdit: (entry: FinanceEntry) => void }) {
  const refresh = useRefreshFinance();
  const [cancelling, setCancelling] = useState(false);
  const [reasonError, setReasonError] = useState<string>();
  const editable = !entry.cancelledAt && !entry.transferId;
  const cancel = useMutation({
    mutationFn: (reason: string) => financeApi.cancelEntry(entry.id, reason),
    onSuccess: () => {
      toast.success(entry.kind === 'expense' ? 'Dépense annulée' : 'Entrée annulée');
      void refresh();
      onClose();
    },
  });
  const attach = useAttachmentUpload(entry.id);

  function submitCancel(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = financeReasonSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if (!parsed.success) return setReasonError(fieldErrors(parsed.error).reason);
    setReasonError(undefined);
    cancel.mutate(parsed.data.reason);
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={entry.label} description={`${CATEGORY_LABELS[entry.category]} · ${ACCOUNT_LABELS[entry.account]}`}>
      <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[14px]">
        <dt className="text-ink-3">Montant</dt>
        <dd className={cn('tabular font-semibold text-ink', entry.cancelledAt && 'line-through')}>{money(entry.amountMinor)}</dd>
        <dt className="text-ink-3">Date</dt>
        <dd className="text-ink">{dayLabel(entry.date)}</dd>
        {entry.supplier && (
          <>
            <dt className="text-ink-3">{entry.kind === 'expense' ? 'Fournisseur' : 'Origine'}</dt>
            <dd className="text-ink">{entry.supplier}</dd>
          </>
        )}
        {entry.note && (
          <>
            <dt className="text-ink-3">Note</dt>
            <dd className="whitespace-pre-line text-ink">{entry.note}</dd>
          </>
        )}
        <dt className="text-ink-3">Saisie</dt>
        <dd className="text-ink-2">
          {entry.createdBy ?? '—'}, le {dayLabel(entry.createdAt)}
        </dd>
        {entry.cancelledAt && (
          <>
            <dt className="text-late">Annulée</dt>
            <dd className="text-late">{entry.cancelReason}</dd>
          </>
        )}
      </dl>
      {entry.transferId && <p className="mt-4 rounded-lg bg-sunken px-3 py-2 text-[13px] text-ink-2">Frais d’un virement : ils s’annulent avec lui, depuis « Trésorerie ».</p>}

      <div className="mt-5 flex flex-wrap gap-2">
        {entry.attachment && <AttachmentButton entryId={entry.id} mime={entry.attachment.mime} />}
        {!entry.cancelledAt && (
          <AttachmentPicker label={entry.attachment ? 'Remplacer le justificatif' : 'Joindre un justificatif'} loading={attach.isPending} onFile={(file) => attach.mutate(file)} />
        )}
      </div>

      {cancelling ? (
        <form onSubmit={submitCancel} noValidate className="mt-5 flex flex-col gap-3">
          <Input label="Motif de l’annulation" name="reason" autoFocus error={reasonError} />
          <FormError message={cancel.isError ? errorMessage(cancel.error) : null} />
          <DialogActions>
            <Button variant="secondary" onClick={() => setCancelling(false)}>Retour</Button>
            <Button type="submit" variant="danger" loading={cancel.isPending}>Annuler la ligne</Button>
          </DialogActions>
        </form>
      ) : (
        editable && (
          <DialogActions>
            <Button variant="secondary" onClick={() => setCancelling(true)}>Annuler la ligne</Button>
            <Button onClick={() => onEdit(entry)}>Corriger</Button>
          </DialogActions>
        )
      )}
    </Dialog>
  );
}

/**
 * Une photo s'ouvre dans un nouvel onglet, ouvert dès le clic pour ne pas être bloqué par le navigateur.
 * Un PDF se télécharge : la politique de sécurité du site peut empêcher de l'afficher depuis une adresse blob.
 */
function AttachmentButton({ entryId, mime }: { entryId: string; mime: string }) {
  const [loading, setLoading] = useState(false);
  async function open() {
    const tab = mime.startsWith('image/') ? window.open('', '_blank') : null;
    setLoading(true);
    try {
      const url = URL.createObjectURL(await financeApi.attachment(entryId));
      if (tab) {
        tab.location.href = url;
      } else {
        const link = document.createElement('a');
        link.href = url;
        link.download = 'justificatif.pdf';
        link.click();
        URL.revokeObjectURL(url);
      }
    } catch (error) {
      tab?.close();
      toast.error('Justificatif illisible', errorMessage(error));
    } finally {
      setLoading(false);
    }
  }
  return (
    <Button size="sm" variant="secondary" loading={loading} onClick={() => void open()}>
      <Paperclip className="size-4" aria-hidden />
      {mime.startsWith('image/') ? 'Voir le justificatif' : 'Télécharger le justificatif'}
    </Button>
  );
}

function AttachmentPicker({ label, loading, onFile }: { label: string; loading?: boolean; onFile: (file: File) => void }) {
  return (
    <label className={cn('inline-flex cursor-pointer items-center gap-2 rounded-(--radius-button) px-3 py-1.5 text-[13px] font-medium text-ink ring-1 ring-line hover:bg-sunken', loading && 'pointer-events-none opacity-60')}>
      <Camera className="size-4" aria-hidden />
      {loading ? 'Envoi…' : label}
      <input
        type="file"
        accept={ATTACHMENT_ACCEPT}
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          event.target.value = '';
          if (file) onFile(file);
        }}
      />
    </label>
  );
}

/** R5 : une photo est réduite dans le navigateur ; un PDF part tel quel, 5 Mo au plus. */
async function prepareAttachment(file: File): Promise<Blob> {
  if (file.type.startsWith('image/')) {
    const { mime, data } = await shrinkImage(file);
    return base64ToBlob(data, mime);
  }
  const problem = attachmentProblem(file);
  if (problem) throw new ImageError(problem);
  return file;
}

function useAttachmentUpload(entryId: string) {
  const refresh = useRefreshFinance();
  return useMutation({
    mutationFn: async (file: File) => financeApi.setAttachment(entryId, await prepareAttachment(file)),
    onSuccess: () => {
      toast.success('Justificatif enregistré');
      void refresh();
    },
    onError: (error) => toast.error('Justificatif refusé', error instanceof ImageError ? error.message : errorMessage(error)),
  });
}

const DIALOG_TITLES = {
  create: { expense: 'Nouvelle dépense', income: 'Autre entrée' },
  confirm: 'Confirmer la charge',
  edit: { expense: 'Corriger la dépense', income: 'Corriger l’entrée' },
} as const;

/** P2, P3, P7, P8 : une seule saisie pour créer, confirmer une charge récurrente ou corriger. */
function EntryDialog({ form, period, onClose }: { form: EntryForm; period: Period; onClose: () => void }) {
  const refresh = useRefreshFinance();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [file, setFile] = useState<File | null>(null);
  const kind: FinanceEntryKind = form.mode === 'create' ? form.kind : form.mode === 'confirm' ? 'expense' : form.entry.kind;
  const initial =
    form.mode === 'edit'
      ? form.entry
      : form.mode === 'confirm'
        ? { ...form.proposal, date: today(), note: null }
        : { amountMinor: undefined, date: defaultDate(period), category: undefined, account: undefined, label: '', supplier: null, note: null };
  const title = form.mode === 'confirm' ? DIALOG_TITLES.confirm : DIALOG_TITLES[form.mode][kind];

  const save = useMutation({
    mutationFn: async (values: { reason?: string } & Parameters<typeof financeApi.createEntry>[0]) => {
      const entry =
        form.mode === 'edit'
          ? await financeApi.updateEntry(form.entry.id, { ...values, reason: values.reason ?? '', version: form.entry.version })
          : await financeApi.createEntry(form.mode === 'confirm' ? { ...values, recurringId: form.proposal.recurringId, recurringMonth: form.proposal.month } : values);
      if (!file) return { attachmentError: null };
      // La ligne existe déjà : un justificatif refusé ne doit pas laisser la saisie ouverte, sinon un second envoi la doublerait.
      try {
        await financeApi.setAttachment(entry.id, await prepareAttachment(file));
        return { attachmentError: null };
      } catch (error) {
        return { attachmentError: error instanceof ImageError ? error.message : errorMessage(error) };
      }
    },
    onSuccess: ({ attachmentError }) => {
      const saved = form.mode === 'edit' ? 'Correction enregistrée' : kind === 'expense' ? 'Dépense enregistrée' : 'Entrée enregistrée';
      if (attachmentError) toast.error(`${saved}, justificatif refusé`, attachmentError);
      else toast.success(saved);
      void refresh();
      onClose();
    },
    onError: () => void refresh(),
  });

  function pickFile(picked: File) {
    const problem = picked.type.startsWith('image/') ? null : attachmentProblem(picked);
    setErrors((current) => {
      const next = { ...current };
      delete next.attachment;
      return problem ? { ...next, attachment: problem } : next;
    });
    setFile(problem ? null : picked);
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const values = Object.fromEntries(new FormData(event.currentTarget)) as Record<string, string>;
    const parsed = financeEntrySchema.safeParse(values);
    const reason = form.mode === 'edit' ? financeReasonSchema.safeParse(values) : null;
    const problems = { ...(parsed.success ? {} : fieldErrors(parsed.error)), ...(reason && !reason.success ? fieldErrors(reason.error) : {}) };
    if (!parsed.success || Object.keys(problems).length > 0) return setErrors(problems);
    setErrors({});
    save.mutate({ ...parsed.data, kind, reason: reason?.data?.reason });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={title} description={form.mode === 'confirm' ? `${form.proposal.label}, prévue le ${dayLabel(form.proposal.dueDate)}` : undefined}>
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <div className="grid grid-cols-2 gap-3">
          <Input label="Montant (F CFA)" name="amountMinor" inputMode="numeric" autoFocus defaultValue={initial.amountMinor ?? ''} error={errors.amountMinor} />
          <Input label="Date" name="date" type="date" max={today()} defaultValue={initial.date} error={errors.date} />
        </div>
        <Input label="Libellé" name="label" defaultValue={initial.label} placeholder={kind === 'expense' ? 'Impression 200 QR' : 'Apport pour la campagne de janvier'} error={errors.label} />
        <div className="grid grid-cols-2 gap-3">
          <Select label="Catégorie" name="category" defaultValue={initial.category ?? ''} error={errors.category}>
            <option value="" disabled>Choisir…</option>
            {CATEGORIES_OF[kind].map((value) => (
              <option key={value} value={value}>{CATEGORY_LABELS[value]}</option>
            ))}
          </Select>
          <Select label="Caisse" name="account" defaultValue={initial.account ?? ''} error={errors.account}>
            <option value="" disabled>Choisir…</option>
            {ACCOUNTS.map((value) => (
              <option key={value} value={value}>{ACCOUNT_LABELS[value]}</option>
            ))}
          </Select>
        </div>
        <Input label={kind === 'expense' ? 'Fournisseur (facultatif)' : 'Origine (facultatif)'} name="supplier" defaultValue={initial.supplier ?? ''} error={errors.supplier} />
        <Textarea label="Note (facultatif)" name="note" rows={2} defaultValue={initial.note ?? ''} error={errors.note} />
        {form.mode !== 'edit' && (
          <div>
            <AttachmentPicker label={file ? file.name : 'Photo du reçu ou PDF (facultatif)'} onFile={pickFile} />
            {errors.attachment && <p role="alert" className="mt-1.5 text-[13px] text-late">{errors.attachment}</p>}
          </div>
        )}
        {form.mode === 'edit' && <Input label="Motif de la correction" name="reason" error={errors.reason} />}
        <FormError message={save.isError ? errorMessage(save.error) : null} />
        <DialogActions>
          <Button variant="secondary" onClick={onClose}>Annuler</Button>
          <Button type="submit" loading={save.isPending}>
            {form.mode === 'confirm' ? 'Confirmer' : 'Enregistrer'}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

/** R10 : déclarer une charge une fois ; l'arrêter quand l'abonnement est résilié. */
function RecurringDialog({ onClose }: { onClose: () => void }) {
  const refresh = useRefreshFinance();
  const [adding, setAdding] = useState(false);
  const [stopping, setStopping] = useState<string | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const query = useQuery({ queryKey: [...FINANCE_KEY, 'recurring'], queryFn: financeApi.recurring });
  const create = useMutation({
    mutationFn: financeApi.createRecurring,
    onSuccess: () => {
      toast.success('Charge récurrente ajoutée');
      setAdding(false);
      void refresh();
    },
  });
  const stop = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) => financeApi.stopRecurring(id, reason),
    onSuccess: () => {
      toast.success('Charge arrêtée');
      setStopping(null);
      void refresh();
    },
  });

  function submitCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = financeRecurringSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    create.mutate(parsed.data);
  }

  function submitStop(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    const parsed = financeReasonSchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    setErrors({});
    stop.mutate({ id, reason: parsed.data.reason });
  }

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title="Charges récurrentes" description="Proposées chaque mois à partir du jour choisi, à confirmer dans « Dépenses ».">
      {query.isPending ? (
        <Spinner />
      ) : query.isError ? (
        <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />
      ) : (
        <ul className="-mx-2 mb-4 divide-y divide-line/60">
          {query.data.length === 0 && <li className="px-2 py-3 text-[14px] text-ink-3">Aucune charge récurrente.</li>}
          {query.data.map((charge) => (
            <li key={charge.id} className="px-2 py-3">
              <div className="flex items-center gap-3">
                <span className="min-w-0 flex-1">
                  <span className={cn('block truncate text-[14px] font-medium', charge.stoppedAt ? 'text-ink-3' : 'text-ink')}>{charge.label}</span>
                  <span className="block truncate text-[13px] text-ink-3">
                    Le {charge.dayOfMonth} de chaque mois · {ACCOUNT_LABELS[charge.account]} · {CATEGORY_LABELS[charge.category]}
                  </span>
                </span>
                <span className="tabular text-[14px] font-semibold text-ink">{money(charge.amountMinor)}</span>
                {charge.stoppedAt ? (
                  <Badge tone="neutral">Arrêtée</Badge>
                ) : (
                  stopping !== charge.id && <Button size="sm" variant="secondary" onClick={() => setStopping(charge.id)}>Arrêter</Button>
                )}
              </div>
              {stopping === charge.id && (
                <form onSubmit={(event) => submitStop(event, charge.id)} noValidate className="mt-3 flex flex-col gap-3">
                  <Input label="Motif" name="reason" autoFocus placeholder="Abonnement résilié" error={errors.reason} />
                  <FormError message={stop.isError ? errorMessage(stop.error) : null} />
                  <div className="flex justify-end gap-2">
                    <Button size="sm" variant="secondary" onClick={() => setStopping(null)}>Retour</Button>
                    <Button size="sm" type="submit" variant="danger" loading={stop.isPending}>Arrêter la charge</Button>
                  </div>
                </form>
              )}
            </li>
          ))}
        </ul>
      )}
      {adding ? (
        <form onSubmit={submitCreate} noValidate className="flex flex-col gap-4 border-t border-line pt-4">
          <Input label="Libellé" name="label" autoFocus placeholder="Render, hébergement" error={errors.label} />
          <div className="grid grid-cols-2 gap-3">
            <Input label="Montant habituel (F CFA)" name="amountMinor" inputMode="numeric" error={errors.amountMinor} />
            <Input label="Jour du mois (1 à 28)" name="dayOfMonth" inputMode="numeric" error={errors.dayOfMonth} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Select label="Catégorie" name="category" defaultValue="" error={errors.category}>
              <option value="" disabled>Choisir…</option>
              {CATEGORIES_OF.expense.map((value) => (
                <option key={value} value={value}>{CATEGORY_LABELS[value]}</option>
              ))}
            </Select>
            <Select label="Caisse" name="account" defaultValue="" error={errors.account}>
              <option value="" disabled>Choisir…</option>
              {ACCOUNTS.map((value) => (
                <option key={value} value={value}>{ACCOUNT_LABELS[value]}</option>
              ))}
            </Select>
          </div>
          <Input label="Fournisseur (facultatif)" name="supplier" error={errors.supplier} />
          <FormError message={create.isError ? errorMessage(create.error) : null} />
          <DialogActions>
            <Button variant="secondary" onClick={() => setAdding(false)}>Retour</Button>
            <Button type="submit" loading={create.isPending}>Ajouter</Button>
          </DialogActions>
        </form>
      ) : (
        <Button variant="secondary" onClick={() => { setErrors({}); setAdding(true); }}>
          <Plus className="size-4" aria-hidden />
          Nouvelle charge récurrente
        </Button>
      )}
    </Dialog>
  );
}
