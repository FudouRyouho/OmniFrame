/**
 * @domain Features / Arsenal / Incarnon Evolution
 */
import { useMemo, useState } from "react";
import { useParams } from "react-router";
import { isWeapon } from "@shared/types";
import type { Scene, WeaponIntent } from "@shared/types/scene";
import { bearerAt, writeLoadoutBearer, type LoadoutWeaponSlot } from "@shared/types/scene-compose";
import { SLOT_TO_ENSEMBLE_CHANNEL } from "@shared/slot-channel";
import StatTable from "@shared/components/items/specs/StatTable";
import CustomPopover from "@shared/components/CustomPopover";
import { HintText, NOT_IMPLEMENTED } from "@shared/components/UnavailableHint";
import { toArsenalEntries } from "@lib/format/stat-entry";
import { useEnsemble, useEnsembleActions } from "@providers/Ensemble/EnsembleProvider";
import { useEquippedItems } from "@providers/Ensemble/use-equipped-items";
import { resolveScene } from "@providers/Ensemble/view-model-source";
import { mountSupport } from "@providers/Ensemble/mount-support";
import EvolutionRing from "./EvolutionRing";
import PerkNode from "./PerkNode";
import { perkLines, tierName } from "./perk-text";
import { chosenPerkId, findEntryForWeapon, useIncarnorCatalog, type IncarnorEntry } from "./use-incarnon-catalog";

const FORMS = [
  { profile: "base", title: "Base stats" },
  { profile: "incarnon_form", title: "Incarnon Form" },
] as const;
const CONDITIONAL_HINT = "Condicional: su bono no se suma en el arsenal";

/** Las stats del arma en una de sus formas, con los perks que se le pasen. */
const statsIn = (scene: Scene, channel: LoadoutWeaponSlot, weapon: WeaponIntent) => {
  const { entities } = resolveScene(writeLoadoutBearer(scene, channel, weapon));
  return toArsenalEntries(entities.find((entity) => entity.channel === channel)?.stats ?? []);
};

interface IncarnonBoardProps {
  channel: LoadoutWeaponSlot;
  weapon: WeaponIntent;
  entry: IncarnorEntry;
}

/**
 * La pantalla de Incarnon, con el reparto de la del juego
 * (`references/visual/screenshots/incarnon.evolutions.png`). Se elige una evolución en el anillo y uno de
 * sus perks bajo el arma; volver a elegirlo lo quita. Al señalar otro, las stats muestran cómo quedarían.
 */
const IncarnonBoard = ({ channel, weapon, entry }: IncarnonBoardProps) => {
  const scene = useEnsemble();
  const { setEvolutionPerk, setActiveProfile } = useEnsembleActions();
  const item = useEquippedItems()[channel];
  const tiers = Object.keys(entry.evolutions);
  const [tier, setTier] = useState(tiers[tiers.length - 1]);
  const [pointed, setPointed] = useState<string | null>(null);
  const [message, setMessage] = useState("");

  const chosen = chosenPerkId(entry, weapon, tier);
  const activeProfile = weapon.activeProfile ?? "base";
  // Las melee no tienen un ataque propio de la forma Incarnon: sus stats son unas solas.
  const hasForm = !!item && isWeapon(item) && !!item.stats?.attacks?.some(({ name }) => name === FORMS[1].title);
  const forms = hasForm ? FORMS : FORMS.slice(0, 1);

  // Un arma sin forma propia repite la primera tabla, que es la única que se muestra.
  const current = useMemo(
    () => FORMS.map(({ profile }) => statsIn(scene, channel, { ...weapon, activeProfile: profile })),
    [scene, channel, weapon],
  );
  const preview = useMemo(() => {
    if (!pointed) return [];
    const evolutionPerks = { ...weapon.evolutionPerks, [Number(tier)]: pointed };
    return FORMS.map(({ profile }) => statsIn(scene, channel, { ...weapon, activeProfile: profile, evolutionPerks }));
  }, [pointed, tier, scene, channel, weapon]);

  const toggle = (perkId: string, name: string) => {
    const isOn = perkId === chosen;
    setEvolutionPerk(channel, Number(tier), isOn ? null : perkId);
    setPointed(null);
    setMessage(isOn ? `${name} quitado` : `${name} elegido`);
  };

  return (
    <div className="wf-incarnon">
      <div className="wf-incarnon__stage">
        <svg className="wf-incarnon__flow" viewBox="0 0 1850 876" aria-hidden="true">
          <path className="haze" d="M430 520C560 480 640 430 760 330S1000 130 1130 118 1440 76 1631 215" />
          <path className="vein" d="M640 350C780 300 960 160 1125 122S1450 90 1631 215M660 380C800 330 900 180 1125 122S1510 130 1631 215" />
          <circle cx="1130" cy="120" r="30" />
          <circle cx="1631" cy="215" r="28" />
        </svg>
        {item?.image && <img className="wf-incarnon__weapon" src={item.image} alt="" />}

        <section className="wf-evopick" aria-label={tierName(tier)}>
          <h2>{tierName(tier)}</h2>
          <p>{tier === "1" ? "The Incarnon Form is always active:" : "Change the upgrade:"}</p>
          <div>
            {Object.entries(entry.evolutions[tier]).map(([perkId, perk]) => {
              const isOn = perkId === chosen;
              const support = tier === "1"
                ? "full"
                : mountSupport(weapon.uniqueName, { kind: "perk", slot: channel, tier: Number(tier), perkId });
              // Uno ya elegido se puede quitar siempre.
              const isUnavailable = support === "none" && !isOn;
              const isFixed = tier === "1";
              const name = perk.name ?? perkId;
              const point = () => setPointed(isOn || isUnavailable ? null : perkId);
              const notes = [
                isOn && "Active",
                support === "none" && NOT_IMPLEMENTED,
                support === "conditional" && CONDITIONAL_HINT,
              ].filter(Boolean);
              return (
                <PerkNode
                  key={perkId}
                  tier={tier}
                  perk={perk}
                  lines={perkLines(entry, weapon.uniqueName, perk)}
                  note={notes.join(" · ") || undefined}
                  aria-label={name}
                  aria-pressed={isOn}
                  aria-disabled={isUnavailable || isFixed || undefined}
                  onClick={isUnavailable || isFixed ? undefined : () => toggle(perkId, name)}
                  onMouseEnter={point}
                  onMouseLeave={() => setPointed(null)}
                  onFocus={point}
                  onBlur={() => setPointed(null)}
                />
              );
            })}
          </div>
        </section>

        <EvolutionRing weapon={weapon} selectedTier={tier} onSelect={setTier} />

        <div className="wf-incarnon__stats">
          {forms.map(({ profile, title }, index) => (
            <section key={profile} aria-label={title}>
              {hasForm ? (
                <CustomPopover popover={<HintText>La forma marcada es la que usa el Arsenal</HintText>} placement="left">
                  <button type="button" aria-pressed={profile === activeProfile} onClick={() => setActiveProfile(channel, profile)}>
                    {title}
                  </button>
                </CustomPopover>
              ) : (
                <h2>{title}</h2>
              )}
              <StatTable stats={current[index]} preview={preview[index]} />
            </section>
          ))}
        </div>
        <p className="wf-incarnon__say" role="status">{message}</p>
      </div>
    </div>
  );
};

export default function IncarnonView() {
  const { category } = useParams<{ category: string }>();
  const scene = useEnsemble();
  const catalog = useIncarnorCatalog();

  const channel = category ? SLOT_TO_ENSEMBLE_CHANNEL[category] : undefined;
  if (!channel || channel === "warframe" || channel === "companion") {
    return <p className="wf-none">Slot no reconocido: {category}</p>;
  }
  const weapon = bearerAt(scene, channel);
  if (!weapon) return <p className="wf-none">No hay ningún arma equipada en este slot</p>;
  if (!catalog) return null;
  const entry = findEntryForWeapon(catalog, weapon.uniqueName);
  if (!entry) return <p className="wf-none">Sin evoluciones Incarnon para esta arma.</p>;

  return <IncarnonBoard key={weapon.uniqueName} channel={channel} weapon={weapon} entry={entry} />;
}
