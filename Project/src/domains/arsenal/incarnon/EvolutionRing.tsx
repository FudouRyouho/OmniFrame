import { useNavigate } from "react-router";
import type { WeaponIntent } from "@shared/types/scene";
import CustomPopover from "@shared/components/CustomPopover";
import IconOrName from "@shared/components/IconOrName";
import { InfoTip } from "@shared/components/InfoTip";
import { perkLines } from "./perk-text";
import { findEntryForWeapon, useIncarnorCatalog } from "./use-incarnon-catalog";

const ROMAN = ["", "I", "II", "III", "IV", "V"];
const SIZE = 252;
const RADIUS = 95;

/** Las evoluciones del arma, unidas en orden. La primera viene con la forma Incarnon. */
const EvolutionRing = ({ slotId, weapon }: { slotId: string; weapon: WeaponIntent }) => {
  const navigate = useNavigate();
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
        const perkId = tier === "1" ? Object.keys(perks)[0] : weapon.evolutionPerks?.[Number(tier)];
        const perk = perkId ? perks[perkId] : undefined;
        const title = `Evolution ${ROMAN[Number(tier)]}`;
        const name = perk?.name ?? perkId ?? "";
        return (
          <CustomPopover
            key={tier}
            placement="left"
            popover={
              <InfoTip
                subtitle={perk && title}
                title={perk ? name : title}
                lines={perk ? perkLines(entry, weapon.uniqueName, perk) : ["Empty"]}
              />
            }
          >
            <button
              type="button"
              className="wf-evo"
              data-first={index === 0 || undefined}
              data-empty={!perk || undefined}
              style={{ left: spots[index].x, top: spots[index].y }}
              aria-label={`${title}: ${perk ? name : "Empty"}`}
              onClick={() => void navigate(`/arsenal/incarnon/${slotId}`)}
            >
              {perk ? (
                <IconOrName src={perk.image_name && `/assets/incarnon-evolutions/${perk.image_name}`} name={name} />
              ) : (
                ROMAN[Number(tier)]
              )}
            </button>
          </CustomPopover>
        );
      })}
    </div>
  );
};

export default EvolutionRing;
