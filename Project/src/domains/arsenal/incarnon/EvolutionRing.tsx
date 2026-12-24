import type { WeaponIntent } from "@shared/types/scene";
import PerkNode from "./PerkNode";
import { perkLines, tierName } from "./perk-text";
import { chosenPerkId, findEntryForWeapon, useIncarnorCatalog } from "./use-incarnon-catalog";

const SIZE = 252;
const RADIUS = 95;

interface EvolutionRingProps {
  weapon: WeaponIntent;
  selectedTier?: string;
  onSelect: (tier: string) => void;
}

/** Las evoluciones del arma, unidas en orden. La primera viene con la forma Incarnon. */
const EvolutionRing = ({ weapon, selectedTier, onSelect }: EvolutionRingProps) => {
  const catalog = useIncarnorCatalog();
  const entry = catalog && findEntryForWeapon(catalog, weapon.uniqueName);
  if (!entry) return null;

  const tiers = Object.entries(entry.evolutions);
  const spots = tiers.map((_, index) => {
    const angle = (index / tiers.length) * 2 * Math.PI - Math.PI / 2;
    return { x: SIZE / 2 + RADIUS * Math.cos(angle), y: SIZE / 2 + RADIUS * Math.sin(angle) };
  });

  return (
    <div className="wf-ring" role="group" aria-label="Incarnon">
      <svg viewBox={`0 0 ${SIZE} ${SIZE}`} aria-hidden="true">
        <polyline points={spots.map(({ x, y }) => `${x},${y}`).join(" ")} />
      </svg>
      {tiers.map(([tier, perks], index) => {
        const perk = perks[chosenPerkId(entry, weapon, tier) ?? ""];
        return (
          <PerkNode
            key={tier}
            tier={tier}
            perk={perk}
            lines={perk ? perkLines(entry, weapon.uniqueName, perk) : []}
            showsTier
            style={{ left: `${(spots[index].x / SIZE) * 100}%`, top: `${(spots[index].y / SIZE) * 100}%` }}
            aria-label={`${tierName(tier)}: ${perk ? perk.name : "Empty"}`}
            aria-pressed={selectedTier === undefined ? undefined : selectedTier === tier}
            onClick={() => onSelect(tier)}
          />
        );
      })}
    </div>
  );
};

export default EvolutionRing;
