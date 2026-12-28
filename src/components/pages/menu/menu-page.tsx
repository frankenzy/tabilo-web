"use client";

import { useFeature, useFeaturePlan } from "@/hooks/use-account";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ArrowUpDown,
  BookOpen,
  ImageOff,
  ImagePlus,
  Lock,
  Plus,
  Search,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import {
  Button,
  Checkbox,
  ConfirmDialog,
  Dialog,
  DialogActions,
  DialogCancel,
  EmptyState,
  ErrorState,
  FilterSelect,
  FormError,
  Input,
  PageHeader,
  Select,
  Textarea,
} from "@/components/ui";
import {
  fieldErrors,
  menuCategoryFormSchema,
  menuItemFormSchema,
  type MenuCategory,
  type MenuItem,
} from "@/contracts";
import { useCurrency } from "@/hooks/use-currency";
import { estKey, useEstablishmentId } from "@/hooks/use-establishment";
import { CATEGORY_ICONS } from "@/constants/menu-icons";
import { cn } from "@/lib/utils";
import { menuApi, menuImageUrl } from "@/services/api";
import { errorMessage, toHttpError } from "@/services/http";
import { useMembership } from "@/stores/auth.store";
import { toast } from "@/stores/toast.store";
import { ImageError, shrinkImage } from "@/utils/image";
import { parseMoney, toMajorInput } from "@/utils/money";
import {
  OptionGroupsEditor,
  type OptionGroupDraft,
} from "./options-editor";
import { SlotsEditor, slotsDraftError } from "./slots-editor";
import type { Slot } from "@/utils/slots";
import {
  BundleGroupsEditor,
  bundleGroupsError,
  type BundleGroupDraft,
} from "./bundle-editor";
import { CategoryImage } from "./category-image";
import { CategoryCard, CategoryJump, CategoryOrder } from "./menu-list";
import { SearchField } from "@/components/ui/filters";
import { MoreMenu } from "@/components/ui/more-menu";
import { filterMenu, NO_ITEM_FILTER, type ItemFilter } from "./menu-filter";
import { Skeleton, SkeletonScreen } from "@/components/ui/skeleton";

/** Écran « Menus » (ex-« Carte », spec 001, P1) : rubriques, articles, prix, photos, ruptures et ordre d'affichage. */

function useMenu() {
  const establishmentId = useEstablishmentId();
  return useQuery({
    queryKey: estKey(establishmentId, "menu"),
    queryFn: () => menuApi.overview(establishmentId),
  });
}

export function MenuPage() {
  const establishmentId = useEstablishmentId();
  const queryClient = useQueryClient();
  const key = estKey(establishmentId, "menu");
  const canManage = (useMembership()?.permissions ?? []).includes(
    "menu.manage",
  );
  // Spec 034, R7 : formules comprises dans Pro.
  const bundles = useFeature("bundles");
  const bundlesPlan = useFeaturePlan("bundles");
  const { data, isPending, isLoadingError, error, refetch } = useMenu();
  const [editingCategory, setEditingCategory] = useState<
    MenuCategory | "new" | null
  >(null);
  const [archivingCategory, setArchivingCategory] =
    useState<MenuCategory | null>(null);
  const [editingItem, setEditingItem] = useState<{
    item?: MenuItem;
    categoryId: string;
    /** Spec 032 : nouvelle formule. */
    bundle?: boolean;
  } | null>(null);
  const [archivingItem, setArchivingItem] = useState<MenuItem | null>(null);
  const [filter, setFilter] = useState<ItemFilter>(NO_ITEM_FILTER);
  const [sorting, setSorting] = useState<"categories" | { categoryId: string } | null>(null);

  const invalidate = () => queryClient.invalidateQueries({ queryKey: key });

  /** Ordre : affichage immédiat, puis retour à l'état serveur si l'API refuse (carte modifiée ailleurs). */
  const reorder = useMutation({
    mutationFn: async (change: {
      categoryId?: string;
      ids: string[];
    }): Promise<void> => {
      if (change.categoryId)
        await menuApi.reorderItems(
          establishmentId,
          change.categoryId,
          change.ids,
        );
      else await menuApi.reorderCategories(establishmentId, change.ids);
    },
    onMutate: async (change) => {
      await queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<MenuCategory[]>(key);
      queryClient.setQueryData<MenuCategory[]>(key, (current = []) => {
        if (!change.categoryId)
          return change.ids
            .map((id) => current.find((c) => c.id === id)!)
            .filter(Boolean);
        return current.map((c) =>
          c.id === change.categoryId
            ? {
                ...c,
                items: change.ids
                  .map((id) => c.items.find((i) => i.id === id)!)
                  .filter(Boolean),
              }
            : c,
        );
      });
      return { previous };
    },
    onError: (e, _change, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
      toast.error("Ordre non enregistré", errorMessage(e));
    },
    onSettled: () => void invalidate(),
  });

  const toggle = useMutation({
    mutationFn: (item: MenuItem) =>
      menuApi.updateItem(establishmentId, item.id, {
        isAvailable: !item.isAvailable,
      }),
    // La case suit le clic tout de suite ; l'état serveur la corrige en cas d'échec.
    onMutate: (item) => {
      void queryClient.cancelQueries({ queryKey: key });
      const previous = queryClient.getQueryData<MenuCategory[]>(key);
      queryClient.setQueryData<MenuCategory[]>(key, (current = []) =>
        current.map((c) => ({
          ...c,
          items: c.items.map((i) =>
            i.id === item.id ? { ...i, isAvailable: !item.isAvailable } : i,
          ),
        })),
      );
      return { previous };
    },
    onSuccess: (updated) => {
      toast.success(
        updated.isAvailable
          ? `« ${updated.name} » est de nouveau disponible`
          : `« ${updated.name} » est en rupture`,
      );
    },
    onError: (e, _item, context) => {
      if (context?.previous) queryClient.setQueryData(key, context.previous);
      toast.error("Modification impossible", errorMessage(e));
    },
    onSettled: () => void invalidate(),
  });

  const archiveCategory = useMutation({
    mutationFn: (id: string) => menuApi.archiveCategory(establishmentId, id),
    onSuccess: () => {
      toast.success("Rubrique supprimée");
      setArchivingCategory(null);
      void invalidate();
    },
    onError: (e) => toast.error("Suppression impossible", errorMessage(e)),
  });

  const archiveItem = useMutation({
    mutationFn: (id: string) => menuApi.archiveItem(establishmentId, id),
    onSuccess: () => {
      toast.success("Article retiré de la carte");
      setArchivingItem(null);
      void invalidate();
    },
    onError: (e) => toast.error("Suppression impossible", errorMessage(e)),
  });

  const shown =
    sorting && sorting !== "categories"
      ? (data ?? []).filter((category) => category.id === sorting.categoryId).map((category) => ({ category, items: category.items }))
      : filterMenu(data ?? [], filter);

  return (
    <>
      <PageHeader
        compact
        title="Menus"
        description={
          canManage
            ? "Ce que vos clients voient et commandent depuis leur table."
            : "La carte proposée aux clients."
        }
        actions={
          canManage && data && data.length > 0 ? (
            <>
              <Button onClick={() => setEditingCategory("new")}>
                <Plus className="size-4" aria-hidden />
                Nouvelle rubrique
              </Button>
              {data.length > 1 && (
                <MoreMenu
                  label="Autres actions"
                  actions={[{ label: "Réorganiser les rubriques", icon: ArrowUpDown, onSelect: () => setSorting("categories") }]}
                />
              )}
            </>
          ) : undefined
        }
      />
      {isPending ? (
        <SkeletonScreen className="grid items-start gap-6 xl:grid-cols-2">
          {Array.from({ length: 4 }, (_, i) => (
            <Skeleton key={i} className="h-80" />
          ))}
        </SkeletonScreen>
      ) : isLoadingError ? (
        <ErrorState
          message={errorMessage(error)}
          onRetry={() => void refetch()}
        />
      ) : data.length === 0 ? (
        <EmptyState
          icon={<BookOpen className="size-6" aria-hidden />}
          title="Votre carte est vide"
          description={
            canManage
              ? "Créez une première rubrique (Plats, Boissons…), puis ajoutez-y vos articles."
              : "Le gérant n’a pas encore créé la carte."
          }
          action={
            canManage ? (
              <Button onClick={() => setEditingCategory("new")}>
                <Plus className="size-4" aria-hidden />
                Créer une rubrique
              </Button>
            ) : undefined
          }
        />
      ) : (
        <div className="flex flex-col gap-4">
          {!sorting && (
            <>
              <section aria-label="Recherche et filtres" className="grid grid-cols-[minmax(0,1fr)_8.5rem] gap-2 sm:grid-cols-[minmax(0,1fr)_12rem] sm:gap-3">
                <SearchField
                  label="Rechercher un article"
                  placeholder="Un article…"
                  value={filter.query}
                  onChange={(query) => setFilter((current) => ({ ...current, query }))}
                />
                <FilterSelect
                  label="Disponibilité"
                  value={filter.availability}
                  onChange={(event) =>
                    setFilter((current) => ({ ...current, availability: event.target.value as ItemFilter["availability"] }))
                  }
                >
                  <option value="all">Tous</option>
                  <option value="available">Disponibles</option>
                  <option value="soldout">Épuisés</option>
                </FilterSelect>
              </section>
              {shown.length > 1 && <CategoryJump categories={shown.map(({ category }) => category)} />}
            </>
          )}
          {sorting === "categories" ? (
            <CategoryOrder
              categories={data}
              busy={reorder.isPending}
              onReorder={(ids) => reorder.mutate({ ids })}
              onDone={() => setSorting(null)}
            />
          ) : shown.length === 0 ? (
            <EmptyState
              icon={<Search className="size-6" aria-hidden />}
              title="Aucun article ne correspond"
              action={
                <Button variant="secondary" onClick={() => setFilter(NO_ITEM_FILTER)}>
                  Effacer la recherche
                </Button>
              }
            />
          ) : (
            <div className="grid grid-cols-1 items-start gap-4 sm:gap-6 xl:grid-cols-2">
              {shown.map(({ category, items }) => (
                <CategoryCard
                  key={category.id}
                  category={category}
                  items={items}
                  canManage={canManage}
                  bundlesAllowed={bundles}
                  sorting={sorting !== null}
                  busy={reorder.isPending}
                  onAdd={() => setEditingItem({ categoryId: category.id })}
                  onAddBundle={() =>
                    bundles
                      ? setEditingItem({ categoryId: category.id, bundle: true })
                      : toast.error(`Les formules sont comprises dans ${bundlesPlan}`, "Voyez la page « Abonnement ».")
                  }
                  onSort={() => setSorting({ categoryId: category.id })}
                  onSortDone={() => setSorting(null)}
                  onEdit={() => setEditingCategory(category)}
                  onArchive={() => setArchivingCategory(category)}
                  onReorder={(ids) => reorder.mutate({ categoryId: category.id, ids })}
                  onToggleItem={(item) => toggle.mutate(item)}
                  onEditItem={(item) => setEditingItem({ item, categoryId: category.id })}
                  onArchiveItem={setArchivingItem}
                />
              ))}
            </div>
          )}
        </div>
      )}

      {editingCategory && (
        <CategoryDialog
          category={editingCategory === "new" ? undefined : editingCategory}
          onClose={() => setEditingCategory(null)}
          onSaved={() => void invalidate()}
        />
      )}
      {editingItem && data && (
        <ItemDialog
          item={editingItem.item}
          bundle={editingItem.bundle || editingItem.item?.isBundle}
          categoryId={editingItem.categoryId}
          categories={data}
          onClose={() => setEditingItem(null)}
          onSaved={() => void invalidate()}
        />
      )}
      {archivingCategory && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setArchivingCategory(null)}
          title={`Supprimer la rubrique « ${archivingCategory.name} » ?`}
          description={`Ses ${archivingCategory.items.length} article(s) disparaissent aussi de la carte. Les commandes passées restent intactes.`}
          confirmLabel="Supprimer"
          danger
          loading={archiveCategory.isPending}
          onConfirm={() => archiveCategory.mutate(archivingCategory.id)}
        />
      )}
      {archivingItem && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && setArchivingItem(null)}
          title={`Retirer « ${archivingItem.name} » de la carte ?`}
          description="Pour une rupture passagère, touchez plutôt son interrupteur. Les commandes passées restent intactes."
          confirmLabel="Retirer"
          danger
          loading={archiveItem.isPending}
          onConfirm={() => archiveItem.mutate(archivingItem.id)}
        />
      )}
    </>
  );
}

function CategoryDialog({
  category,
  onClose,
  onSaved,
}: {
  category?: MenuCategory;
  onClose: () => void;
  onSaved: () => void;
}) {
  const establishmentId = useEstablishmentId();
  const [error, setError] = useState<string>();
  const [icon, setIcon] = useState(category?.icon ?? "utensils");
  // Photo : null = inchangée ; 'remove' = à retirer ; sinon la photo réduite à envoyer.
  const [photo, setPhoto] = useState<
    { mime: string; data: string } | "remove" | null
  >(null);
  const [photoError, setPhotoError] = useState<string>();
  const [preparing, setPreparing] = useState(false);
  const save = useMutation({
    mutationFn: async (name: string) => {
      const saved = category
        ? await menuApi.updateCategory(establishmentId, category.id, {
            name,
            icon,
          })
        : await menuApi.createCategory(establishmentId, { name, icon });
      if (photo === "remove" && category?.imageId)
        await menuApi.removeCategoryImage(establishmentId, saved.id);
      else if (photo && photo !== "remove")
        await menuApi.setCategoryImage(establishmentId, saved.id, photo);
      return saved;
    },
    onSuccess: () => {
      toast.success(category ? "Rubrique modifiée" : "Rubrique créée");
      onSaved();
      onClose();
    },
    onError: () => onSaved(),
  });

  async function pick(file: File | undefined) {
    if (!file) return;
    setPhotoError(undefined);
    setPreparing(true);
    try {
      setPhoto(await shrinkImage(file));
    } catch (e) {
      setPhotoError(e instanceof ImageError ? e.message : "Photo illisible.");
    } finally {
      setPreparing(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = menuCategoryFormSchema.safeParse({
      name: new FormData(event.currentTarget).get("name"),
    });
    if (!parsed.success) return setError(fieldErrors(parsed.error).name);
    setError(undefined);
    save.mutate(parsed.data.name);
  }

  const previewSrc =
    photo && photo !== "remove"
      ? `data:${photo.mime};base64,${photo.data}`
      : photo === "remove"
        ? null
        : category?.imageId
          ? menuImageUrl(category.imageId)
          : null;
  const saveError = save.isError
    ? (IMAGE_ERRORS[toHttpError(save.error).code] ?? errorMessage(save.error))
    : null;

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      locked={save.isPending}
      title={category ? "Modifier la rubrique" : "Nouvelle rubrique"}
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Input
          label="Nom"
          name="name"
          defaultValue={category?.name}
          placeholder="Ex. : Boissons"
          error={error}
          autoFocus
          maxLength={40}
        />
        <fieldset>
          <legend className="text-sm font-medium text-ink">
            Image vue par les clients
          </legend>
          <p className="mt-0.5 mb-2 text-sm text-ink-3">
            Beaucoup de clients choisissent par l’image : prenez un pictogramme
            clair, ou une photo.
          </p>
          <div className="grid grid-cols-7 gap-1.5">
            {CATEGORY_ICONS.map(({ key, label, icon: Icon }) => (
              <button
                key={key}
                type="button"
                aria-pressed={icon === key}
                aria-label={label}
                title={label}
                onClick={() => setIcon(key)}
                className={cn(
                  "grid aspect-square place-items-center rounded-lg ring-1 ring-inset",
                  icon === key
                    ? "bg-ink text-white ring-ink"
                    : "bg-surface text-ink-2 ring-line hover:bg-sunken",
                )}
              >
                <Icon className="size-5" aria-hidden />
              </button>
            ))}
          </div>
          <div className="mt-3 flex items-center gap-3">
            {previewSrc ? (
              // eslint-disable-next-line @next/next/no-img-element -- aperçu local ou image de l'API
              <img
                src={previewSrc}
                alt="Aperçu de la rubrique"
                className="size-14 rounded-xl object-cover"
              />
            ) : (
              <CategoryImage
                icon={icon}
                imageId={null}
                name="Aperçu de la rubrique"
                className="size-14 rounded-xl"
              />
            )}
            <div className="flex flex-col items-start gap-1">
              <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-surface px-3 text-sm font-medium text-ink ring-1 ring-line ring-inset hover:bg-sunken">
                <ImagePlus className="size-4" aria-hidden />
                {preparing
                  ? "Préparation…"
                  : previewSrc
                    ? "Changer la photo"
                    : "Utiliser une photo à la place"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => void pick(e.target.files?.[0])}
                  disabled={preparing}
                />
              </label>
              {previewSrc && (
                <button
                  type="button"
                  className="text-sm text-ink-3 underline underline-offset-4 hover:text-ink"
                  onClick={() => setPhoto(category?.imageId ? "remove" : null)}
                >
                  Revenir au pictogramme
                </button>
              )}
            </div>
          </div>
          {photoError && (
            <p role="alert" className="mt-1.5 text-sm text-late">
              {photoError}
            </p>
          )}
        </fieldset>
        <FormError message={saveError} />
        <DialogActions>
          <DialogCancel disabled={save.isPending} />
          <Button type="submit" loading={save.isPending} disabled={preparing}>
            {category ? "Enregistrer" : "Créer"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}

const IMAGE_ERRORS: Record<string, string> = {
  IMAGE_TOO_LARGE: "La photo dépasse 300 Ko.",
  IMAGE_INVALID: "Ce fichier n’est pas une image valide.",
  IMAGE_TYPE_UNSUPPORTED: "Format accepté : JPEG, PNG ou WebP.",
};

interface ItemDialogProps {
  item?: MenuItem;
  /** Spec 032 : l'article est une formule (création ou modification). */
  bundle?: boolean;
  categoryId: string;
  categories: MenuCategory[];
  onClose: () => void;
  onSaved: () => void;
}

function ItemDialog({
  item,
  bundle = false,
  categoryId,
  categories,
  onClose,
  onSaved,
}: ItemDialogProps) {
  const establishmentId = useEstablishmentId();
  const currency = useCurrency();
  const [errors, setErrors] = useState<Record<string, string>>({});
  // Spec 032 : rubriques de la formule, deux par défaut (Plat, Boisson).
  // Spec 033, R1 : promotion active et son prix ; spec 034, R4 : comprise dans Pro.
  const promotions = useFeature("promotions");
  const promotionsPlan = useFeaturePlan("promotions");
  const [promo, setPromo] = useState(item?.promoPriceMinor != null);
  // Spec 039 : créneaux de la promotion (vide = permanente) et de disponibilité (vide = toujours).
  const [promoSlots, setPromoSlots] = useState<Slot[]>(item?.promoSlots ?? []);
  const [availabilitySlots, setAvailabilitySlots] = useState<Slot[]>(
    item?.availabilitySlots ?? [],
  );
  // Spec 038 : options et suppléments (plats seulement, module de Pro).
  const optionsAllowed = useFeature("options");
  const optionsPlan = useFeaturePlan("options");
  const [optionGroups, setOptionGroups] = useState<OptionGroupDraft[]>(() =>
    (item?.optionGroups ?? []).map((group) => ({
      key: group.id,
      name: group.name,
      multiple: group.multiple,
      required: group.required,
      options: group.options.map((option) => ({
        key: option.id,
        id: option.id,
        name: option.name,
        price: toMajorInput(option.priceMinor, currency),
        isAvailable: option.isAvailable,
      })),
    })),
  );
  const [groups, setGroups] = useState<BundleGroupDraft[]>(() =>
    item?.isBundle
      ? item.groups.map((group) => ({ key: group.id, name: group.name, choiceIds: group.choiceIds }))
      : [
          { key: "plat", name: "Plat", choiceIds: [] },
          { key: "boisson", name: "Boisson", choiceIds: [] },
        ],
  );
  // Photo : null = inchangée ; 'remove' = à retirer ; sinon la photo réduite à envoyer.
  const [photo, setPhoto] = useState<
    { mime: string; data: string } | "remove" | null
  >(null);
  const [photoError, setPhotoError] = useState<string>();
  const [preparing, setPreparing] = useState(false);

  const save = useMutation({
    mutationFn: async (body: Parameters<typeof menuApi.createItem>[1]) => {
      const saved = item
        ? await menuApi.updateItem(establishmentId, item.id, body)
        : await menuApi.createItem(establishmentId, body);
      if (photo === "remove" && item?.imageId)
        await menuApi.removeImage(establishmentId, saved.id);
      else if (photo && photo !== "remove")
        await menuApi.setImage(establishmentId, saved.id, photo);
      return saved;
    },
    onSuccess: () => {
      toast.success(
        bundle
          ? item
            ? "Formule modifiée"
            : "Formule ajoutée"
          : item
            ? "Article modifié"
            : "Article ajouté",
      );
      onSaved();
      onClose();
    },
    // L'article a pu être enregistré avant l'échec de la photo : on rafraîchit la carte dans tous les cas.
    onError: () => onSaved(),
  });

  async function pick(file: File | undefined) {
    if (!file) return;
    setPhotoError(undefined);
    setPreparing(true);
    try {
      setPhoto(await shrinkImage(file));
    } catch (e) {
      setPhotoError(e instanceof ImageError ? e.message : "Photo illisible.");
    } finally {
      setPreparing(false);
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const parsed = menuItemFormSchema.safeParse({
      categoryId: form.get("categoryId"),
      name: form.get("name"),
      description: form.get("description") ?? "",
      price: form.get("price"),
      isAvailable: form.get("isAvailable") === "on",
    });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error));
    const priceMinor = parseMoney(parsed.data.price, currency);
    if (priceMinor === null) return setErrors({ price: "Prix invalide." });
    const groupsError = bundle ? bundleGroupsError(groups) : null;
    if (groupsError) return setErrors({ groups: groupsError });
    // Spec 038 et 039 : contrôles des options et des créneaux, comme l'API.
    const slotsError =
      slotsDraftError(promoSlots) ?? slotsDraftError(availabilitySlots);
    if (slotsError) return setErrors({ slots: slotsError });
    const options = [];
    for (const group of optionGroups) {
      if (!group.name.trim() || group.options.length < 2)
        return setErrors({
          options: "Chaque groupe a un nom et au moins deux options.",
        });
      const parsedOptions = [];
      for (const option of group.options) {
        const priceMinor = parseMoney(option.price || "0", currency);
        if (!option.name.trim() || priceMinor === null)
          return setErrors({
            options: `Vérifiez les options de « ${group.name} » (nom et supplément).`,
          });
        parsedOptions.push({
          ...(option.id ? { id: option.id } : {}),
          name: option.name.trim(),
          priceMinor,
          isAvailable: option.isAvailable,
        });
      }
      options.push({
        name: group.name.trim(),
        multiple: group.multiple,
        required: group.required,
        options: parsedOptions,
      });
    }
    let promoPriceMinor: number | null = null;
    if (promo) {
      promoPriceMinor = parseMoney(String(form.get("promoPrice") ?? ""), currency);
      if (promoPriceMinor === null) return setErrors({ promoPrice: "Prix promotionnel invalide." });
      if (promoPriceMinor >= priceMinor) return setErrors({ promoPrice: "Le prix promotionnel doit être inférieur au prix." });
    }
    setErrors({});
    const { categoryId, name, description, isAvailable } = parsed.data;
    save.mutate({
      categoryId,
      name,
      description: description || null,
      priceMinor,
      isAvailable,
      ...(promo || item?.promoPriceMinor != null ? { promoPriceMinor } : {}),
      ...(promo
        ? {
            promoSlots: promoSlots.length > 0 ? promoSlots : null,
            promoName: String(form.get("promoName") ?? "").trim() || null,
          }
        : item?.promoSlots
          ? { promoSlots: null }
          : {}),
      ...(availabilitySlots.length > 0 || item?.availabilitySlots
        ? {
            availabilitySlots:
              availabilitySlots.length > 0 ? availabilitySlots : null,
          }
        : {}),
      ...(!bundle && (options.length > 0 || (item?.optionGroups.length ?? 0) > 0)
        ? { optionGroups: options }
        : {}),
      ...(bundle
        ? {
            groups: groups.map((group) => ({
              name: group.name.trim(),
              choiceIds: group.choiceIds,
            })),
          }
        : {}),
    });
  }

  const previewSrc =
    photo && photo !== "remove"
      ? `data:${photo.mime};base64,${photo.data}`
      : photo === "remove"
        ? null
        : item?.imageId
          ? menuImageUrl(item.imageId)
          : null;
  const saveError = save.isError
    ? (IMAGE_ERRORS[toHttpError(save.error).code] ?? errorMessage(save.error))
    : null;

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && onClose()}
      locked={save.isPending}
      title={
        bundle
          ? item
            ? "Modifier la formule"
            : "Nouvelle formule"
          : item
            ? "Modifier l’article"
            : "Nouvel article"
      }
    >
      <form onSubmit={submit} noValidate className="flex flex-col gap-4">
        <Input
          label="Nom"
          name="name"
          defaultValue={item?.name}
          placeholder={bundle ? "Ex. : Menu midi" : "Ex. : Garba"}
          error={errors.name}
          autoFocus
          maxLength={60}
        />
        <Textarea
          label="Description (facultatif)"
          name="description"
          defaultValue={item?.description ?? ""}
          error={errors.description}
          rows={2}
          maxLength={200}
        />
        <div className="grid grid-cols-2 gap-3">
          <Input
            label={`Prix (${currency})`}
            name="price"
            inputMode="decimal"
            defaultValue={item ? toMajorInput(item.priceMinor, currency) : ""}
            error={errors.price}
            placeholder={currency === "XOF" ? "1500" : "8,50"}
          />
          <Select
            label="Rubrique"
            name="categoryId"
            defaultValue={categoryId}
            error={errors.categoryId}
          >
            {categories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
        </div>
        <fieldset>
          <legend className="mb-1.5 text-sm font-medium text-ink">
            Photo (facultatif)
          </legend>
          <div className="flex items-center gap-3">
            {previewSrc ? (
              // eslint-disable-next-line @next/next/no-img-element -- aperçu local ou image de l'API
              <img
                src={previewSrc}
                alt="Aperçu"
                className="size-16 rounded-lg object-cover"
              />
            ) : (
              <span className="grid size-16 place-items-center rounded-lg bg-sunken text-ink-3">
                <ImageOff className="size-5" aria-hidden />
              </span>
            )}
            <div className="flex flex-col items-start gap-1">
              <label className="inline-flex h-8 cursor-pointer items-center gap-1.5 rounded-lg bg-surface px-3 text-sm font-medium text-ink ring-1 ring-line ring-inset hover:bg-sunken">
                <ImagePlus className="size-4" aria-hidden />
                {preparing
                  ? "Préparation…"
                  : previewSrc
                    ? "Changer la photo"
                    : "Choisir une photo"}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="sr-only"
                  onChange={(e) => void pick(e.target.files?.[0])}
                  disabled={preparing}
                />
              </label>
              {previewSrc && (
                <button
                  type="button"
                  className="text-sm text-ink-3 underline underline-offset-4 hover:text-ink"
                  onClick={() => setPhoto(item?.imageId ? "remove" : null)}
                >
                  Retirer la photo
                </button>
              )}
            </div>
          </div>
          {photoError && (
            <p role="alert" className="mt-1.5 text-sm text-late">
              {photoError}
            </p>
          )}
        </fieldset>
        {bundle && (
          <div>
            <BundleGroupsEditor
              groups={groups}
              categories={categories}
              excludeId={item?.id}
              onChange={setGroups}
            />
            {errors.groups && (
              <p role="alert" className="mt-1.5 text-sm text-late">
                {errors.groups}
              </p>
            )}
          </div>
        )}
        {/* Spec 033, P1 : prix promotionnel, ancien prix barré chez le client. */}
        <div className="flex flex-col gap-2">
          <label className="flex items-center gap-2 text-sm font-medium text-ink">
            <input
              type="checkbox"
              checked={promo}
              disabled={!promotions && !promo}
              onChange={(event) => setPromo(event.target.checked)}
              className="size-4 accent-[var(--color-late)]"
            />
            Promotion
            {!promotions && (
              <span className="inline-flex items-center gap-1 text-xs font-normal text-ink-3">
                <Lock className="size-3" aria-hidden />
                Avec {promotionsPlan}
              </span>
            )}
          </label>
          {promo && (
            <Input
              label={`Prix promotionnel (${currency})`}
              name="promoPrice"
              inputMode="decimal"
              defaultValue={item?.promoPriceMinor != null ? toMajorInput(item.promoPriceMinor, currency) : ""}
              error={errors.promoPrice}
              hint="Le client voit l’ancien prix barré. Décochez pour finir la promotion."
            />
          )}
          {promo && (
            // Spec 039, P1 : promotion programmée (happy hour).
            <>
              <Input
                label="Nom de la promotion (facultatif)"
                name="promoName"
                defaultValue={item?.promoName ?? ""}
                placeholder="Happy hour"
                maxLength={30}
              />
              <SlotsEditor
                label="Créneaux de la promotion (aucun = toute la journée)"
                slots={promoSlots}
                onChange={setPromoSlots}
              />
            </>
          )}
        </div>
        {promotions && (
          // Spec 039, P2 : disponible seulement à certaines heures.
          <SlotsEditor
            label="Disponible seulement à certaines heures (aucun créneau = toujours)"
            slots={availabilitySlots}
            onChange={setAvailabilitySlots}
          />
        )}
        {errors.slots && (
          <p role="alert" className="text-sm text-late">
            {errors.slots}
          </p>
        )}
        {!bundle &&
          (optionsAllowed ? (
            <div>
              <OptionGroupsEditor
                groups={optionGroups}
                currency={currency}
                onChange={setOptionGroups}
              />
              {errors.options && (
                <p role="alert" className="mt-1.5 text-sm text-late">
                  {errors.options}
                </p>
              )}
            </div>
          ) : (
            <p className="inline-flex items-center gap-1.5 text-sm text-ink-3">
              <Lock className="size-3.5" aria-hidden />
              Options et suppléments : avec la formule {optionsPlan}
            </p>
          ))}
        <Checkbox
          label="Disponible"
          hint="Décochez en cas de rupture : l’article reste affiché, mais ne peut plus être commandé."
          name="isAvailable"
          defaultChecked={item?.isAvailable ?? true}
        />
        <FormError message={saveError} />
        <DialogActions>
          <DialogCancel disabled={save.isPending} />
          <Button type="submit" loading={save.isPending} disabled={preparing}>
            {item ? "Enregistrer" : "Ajouter"}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  );
}
