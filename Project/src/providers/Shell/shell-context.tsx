/**
 * @domain Integration / Providers / Shell
 * @SSoT docs/domains/ui-ux/shell-status.md
 * @status activo
 */
import { createContext, useContext, useMemo } from "react";
import { useLocation } from "react-router";
import { SLOT_TO_ENSEMBLE_CHANNEL } from "@shared/slot-channel";
import type { LoadoutSlot } from "@shared/types/scene-compose";

// ---------------------------------------------------------------------------
// Types
// ---------------------------------------------------------------------------

export type ShellZone =
  | "equipment"
  | "arsenal"
  | "profile"
  | "options"
  | "dev"
  | "home";

export type FooterKind = "none" | "item-details" | "arsenal" | "upgrade" | "archon-shards" | "incarnon" | "advanced";

const ARSENAL_FOOTERS: readonly string[] = ["upgrade", "archon-shards", "incarnon", "advanced"] satisfies FooterKind[];

/** Texto fijo, o el nombre del ítem equipado en un canal: el resolver no conoce la build. */
export type TitlePart = string | { channel: LoadoutSlot };

/** Lo que dice el encabezado: `section/item`. */
export type ShellTitle = { section: TitlePart; item?: TitlePart };

export type ShellContextValue = {
  zone: ShellZone;
  /** Sub-vista dentro de la zona. Ej: "warframes", "primary". Null fuera de /equipment. */
  view: string | null;
  /** True cuando la ruta tiene 3 segmentos bajo /equipment/<view>/<entity>. */
  isDetail: boolean;
  /** Tercer segmento decodificado. Ej: "Boltor Prime". */
  entityId: string | null;
  footerKind: FooterKind;
  title: ShellTitle;
};

// ---------------------------------------------------------------------------
// Pure resolver — sin hooks, testeable en aislamiento
// ---------------------------------------------------------------------------

const words = (slug: string) => slug.replace(/-/g, " ");

const CHANNEL_LABELS: Record<LoadoutSlot, string> = {
  warframe: "Warframe",
  primary: "Primary",
  secondary: "Secondary",
  melee: "Melee",
  companion: "Companion",
  companion_weapon: "Companion Weapon",
};

function getArsenalTitle(view: string | null, slotId: string | null): ShellTitle {
  const channel = slotId ? SLOT_TO_ENSEMBLE_CHANNEL[slotId] : undefined;
  const equipped = channel && { channel };
  switch (view) {
    case "upgrade":
      return { section: "Upgrades", item: equipped };
    case "advanced":
      return { section: "Advanced", item: equipped ?? "Arsenal" };
    case "incarnon":
      return { section: "Incarnon", item: equipped };
    case "archon-shards":
      return { section: { channel: "warframe" }, item: "Archon Shards" };
    case "swap":
      return { section: "Arsenal", item: channel && CHANNEL_LABELS[channel] };
    default:
      return { section: "Arsenal" };
  }
}

function getTitle(
  zone: ShellZone,
  view: string | null,
  isDetail: boolean,
  entityId: string | null,
  rawPathname: string,
): ShellTitle {
  switch (zone) {
    case "equipment":
      if (view === "rivens") return { section: "Rivens" };
      return isDetail ? { section: "Item Details" } : { section: "Equipment", item: view ? words(view) : undefined };
    case "arsenal":
      return getArsenalTitle(view, entityId);
    case "profile":
      return { section: "Profile" };
    case "options":
      return { section: "Options", item: "Theme" };
    case "dev":
      return { section: "Dev", item: words(rawPathname.replace(/^\/dev\/?/, "")).trim() || undefined };
    default:
      return { section: "OmniFrame" };
  }
}

export function resolveShell(pathname: string): ShellContextValue {
  const segments = pathname.split("/").filter(Boolean);
  const [first, second, third] = segments;

  let zone: ShellZone = "home";
  let view: string | null = null;
  let isDetail = false;
  let entityId: string | null = null;
  let footerKind: FooterKind = "none";

  if (first === "equipment") {
    zone = "equipment";
    view = second ?? null;
    isDetail = segments.length === 3;
    entityId = isDetail && third ? decodeURIComponent(third) : null;
    footerKind = isDetail && view !== "rivens" ? "item-details" : "none";
  } else if (first === "arsenal") {
    zone = "arsenal";
    view = second ?? null;
    entityId = third ? decodeURIComponent(third) : null;
    footerKind = view === null ? "arsenal" : ARSENAL_FOOTERS.includes(view) ? (view as FooterKind) : "none";
  } else if (first === "profile") {
    zone = "profile";
  } else if (first === "options") {
    zone = "options";
  } else if (first === "dev") {
    zone = "dev";
  }

  const title = getTitle(zone, view, isDetail, entityId, pathname);

  return { zone, view, isDetail, entityId, footerKind, title };
}

// ---------------------------------------------------------------------------
// Context + Provider
// ---------------------------------------------------------------------------

const ShellContext = createContext<ShellContextValue | null>(null);

export const ShellProvider = ({ children }: { children: React.ReactNode }) => {
  const { pathname } = useLocation();

  const value = useMemo(() => resolveShell(pathname), [pathname]);

  return (
    <ShellContext.Provider value={value}>
      {children}
    </ShellContext.Provider>
  );
};

export const useShell = (): ShellContextValue => {
  const ctx = useContext(ShellContext);
  if (!ctx) {
    throw new Error("useShell must be used within ShellProvider");
  }
  return ctx;
};
