import { useQuery } from "@tanstack/react-query";
import { Minus, ShoppingBag, TrendingDown, TrendingUp } from "lucide-react";
import { CategoryImage } from "@/components/pages/menu/category-image";
import { dishImages } from "@/components/pages/orders/orders-logic";
import type { SalesPeriod, TopItem } from "@/contracts";
import { estKey, useEstablishmentId } from "@/hooks/use-establishment";
import { cn } from "@/lib/utils";
import { menuApi } from "@/services/api";
import { RANK_COLORS, trendHint, trendOf, type Trend } from "./today-logic";

const ROW = 76; // hauteur d'une ligne du top 3, en px : sert au glissement d'un rang à l'autre.

const TREND: Record<
  Trend,
  { icon: typeof TrendingUp; className: string; label: string }
> = {
  up: { icon: TrendingUp, className: "text-done", label: "En hausse" },
  new: { icon: TrendingUp, className: "text-done", label: "Nouveau" },
  down: { icon: TrendingDown, className: "text-late", label: "En baisse" },
  same: { icon: Minus, className: "text-ink-3", label: "Stable" },
};

const EMPTY: Record<SalesPeriod, string> = {
  day: "Aucune commande aujourd’hui",
  month: "Aucune commande ce mois-ci",
  year: "Aucune commande cette année",
};

export function TopItems({ items, period }: { items: TopItem[]; period: SalesPeriod }) {
  const establishmentId = useEstablishmentId();
  const menu = useQuery({
    queryKey: estKey(establishmentId, "menu"),
    queryFn: () => menuApi.overview(establishmentId),
  });
  const images = dishImages(menu.data);
  if (items.length === 0) {
    return (
      <p className="mt-6 flex flex-col items-center gap-2 py-10 text-center text-sm text-ink-3">
        <ShoppingBag className="size-6" aria-hidden />
        {EMPTY[period]}
      </p>
    );
  }
  return (
    // Spec 008, R6 : chaque ligne est placée à « rang × hauteur » ; quand le rang change, elle glisse.
    <ol
      className="relative mt-3"
      style={{ height: items.length * ROW }}
      aria-label="Produits les plus commandés"
    >
      {items.map((item) => {
        const color = RANK_COLORS[item.rank];
        const trend = trendOf(item.rank, item.previousRank);
        const Trend = TREND[trend];
        const image = images.get(item.menuItemId);
        return (
          <li
            key={item.menuItemId}
            className="absolute inset-x-0 top-0 transition-transform duration-(--duree-micro) ease-spring motion-reduce:transition-none"
            style={{
              transform: `translateY(${(item.rank - 1) * ROW}px)`,
              height: ROW - 8,
            }}
            data-testid={`top-${item.rank}`}
          >
            <div className="relative flex h-full items-center gap-2 overflow-hidden rounded-xl bg-sunken/60 pr-2.5 pl-3.5">
              <span
                className={cn("absolute inset-y-0 left-0 w-1.5", color.edge)}
                aria-hidden
              />
              <span
                className={cn(
                  "tabular grid size-7 shrink-0 place-items-center rounded-full text-sm font-bold",
                  color.badge,
                )}
                aria-label={`${item.rank}${item.rank === 1 ? "er" : "e"} (${color.name})`}
              >
                {item.rank}
              </span>
              <CategoryImage
                icon={image?.icon ?? "utensils"}
                imageId={image?.imageId ?? null}
                name=""
                className="size-9 shrink-0 rounded-lg"
              />
              <span className="line-clamp-2 min-w-0 flex-1 text-sm leading-tight font-medium text-ink">
                {item.name}
              </span>
              <span className="tabular shrink-0 overflow-hidden text-lg font-bold text-ink">
                <span
                  key={item.quantity}
                  className="inline-block animate-number-in"
                >
                  ×{item.quantity}
                </span>
              </span>
              <span
                className={cn(
                  "flex shrink-0 items-center gap-1 text-xs font-semibold",
                  Trend.className,
                )}
                title={trendHint(item.previousRank, period)}
              >
                <Trend.icon className="size-5" aria-hidden />
                {trend === "new" && <span>Nouveau</span>}
                <span className="sr-only">
                  {Trend.label}, {trendHint(item.previousRank, period)}
                </span>
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
