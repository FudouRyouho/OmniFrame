import type { ReactNode } from "react";
import type { Companion, Warframe, Weapon } from "@shared/types";
import { categoryOf, type ItemCategory } from "@lib/i18n/category-icons";
import { polarityGlyph } from "@lib/mod-card";
import TintedIcon from "@shared/components/TintedIcon";

export type DetailItem = Warframe | Weapon | Companion;

const Glyph = ({ polarity }: { polarity: string }) => (
  <i className="wf-glyph" role="img" aria-label={polarity}>{polarityGlyph(polarity)}</i>
);
const Line = ({ d }: { d: string }) => <svg viewBox="0 0 28 28" aria-hidden="true"><path d={d} /></svg>;
const Category = ({ name }: { name: ItemCategory }) => <TintedIcon src={categoryOf(name).icon} />;

const WEAPON_SLOTS = ["primary", "secondary", "melee"] as const;
const COMPANION_KINDS: Record<string, string> = { sentinel: "Sentinel", moa: "MOA", hound: "Hound", pet: "Beast" };

function kindOf(item: DetailItem): { icon: ItemCategory; text: string } {
  if (item.domain === "warframe") return { icon: "warframe", text: "Warframe" };
  if (item.domain === "companion") return { icon: "companion", text: COMPANION_KINDS[item.kind] ?? item.kind };
  const category = item.category ?? "Weapon";
  const icon = WEAPON_SLOTS.find((slot) => slot === category.toLowerCase()) ?? "primary";
  return { icon, text: item.type && item.type !== category ? `${category} (${item.type})` : category };
}

/** Lo que el juego dice del ítem antes de sus stats: qué es, maestría, comercio y polaridades. */
const ItemFacts = ({ item }: { item: DetailItem }) => {
  const kind = kindOf(item);
  const aura = item.domain === "warframe" && polarityGlyph(item.aura) ? item.aura : undefined;
  const polarities = (item.polarities ?? []).filter((polarity) => polarityGlyph(polarity));
  const facts: [key: string, icon: ReactNode, text: ReactNode][] = [["kind", <Category name={kind.icon} />, kind.text]];
  if (item.mastery_req) facts.push(["mastery", <Line d="m5 12 9-8 9 8M5 19l9-8 9 8M9 24l5-5 5 5" />, `${item.mastery_req} required`]);
  if ("tradable" in item && item.tradable) facts.push(["trade", <Line d="M10 4H4v20h6M18 4h6v20h-6M9 10l-5 4 5 4M19 10l5 4-5 4" />, "Tradeable"]);
  if (aura) facts.push(["aura", <Category name="aura" />, <>Aura <Glyph polarity={aura} /></>]);
  if (polarities.length > 0) {
    facts.push(["polarities", <Category name="mod" />, polarities.map((polarity, index) => <Glyph key={index} polarity={polarity} />)]);
  }

  return (
    <ul className="wf-facts">
      {facts.map(([key, icon, text]) => <li key={key}>{icon}<span>{text}</span></li>)}
    </ul>
  );
};

export default ItemFacts;
