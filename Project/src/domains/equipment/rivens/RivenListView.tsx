import { useState } from "react";
import { useNavigate } from "react-router";
import Select from "@shared/components/controls/Select";
import { ModCardFace } from "@shared/components/items/cards/ModCard";
import { deleteRiven, loadRivens } from "@lib/riven-storage";
import { rivenCard } from "@shared/riven/riven-card";
import { RIVEN_MODS } from "@shared/riven/riven-weapons";
import { useRivenCatalog } from "./use-riven-catalog";

/** The saved Rivens, and where a new one starts. */
const RivenListView = () => {
  const navigate = useNavigate();
  const { families, modById, isLoading } = useRivenCatalog();
  const [rivens, setRivens] = useState(() => loadRivens());
  const [family, setFamily] = useState("");
  const [confirming, setConfirming] = useState<string | null>(null);

  if (isLoading) return <p className="p-6 text-2xl">Cargando…</p>;

  const chosen = family || families[0]?.family || "";
  const remove = (id: string) => {
    if (confirming !== id) return setConfirming(id);
    deleteRiven(id);
    setRivens(loadRivens());
    setConfirming(null);
  };

  return (
    <div className="wf-rivens">
      <section className="wf-rivennew" aria-label="New Riven">
        <h2>New Riven</h2>
        <Select label="Weapon family" value={chosen} options={families.map((entry) => entry.family)} onChange={setFamily} />
        <button type="button" className="wf-button" onClick={() => navigate(`/equipment/rivens/new?weapon=${encodeURIComponent(chosen)}`)}>
          Create
        </button>
      </section>
      <section className="wf-rivens__grid" aria-label="Saved Rivens">
        {rivens.length === 0 && <p className="wf-rivens__none">No Rivens saved yet.</p>}
        {rivens.map((riven) => {
          const entry = families.find((candidate) => candidate.family === riven.weapon);
          const catalog = entry && modById.get(RIVEN_MODS[entry.rivenClass]);
          return (
            <article key={riven.id} className="wf-rivencard" aria-label={`${riven.weapon} Riven`}>
              {catalog
                ? <ModCardFace mod={rivenCard(catalog, riven, entry.rivenClass)} isExpanded />
                : <p>{riven.weapon} Riven: weapon not found</p>}
              <div>
                <button type="button" className="wf-button" disabled={!entry} onClick={() => navigate(`/equipment/rivens/${riven.id}`)}>Edit</button>
                <button type="button" className="wf-button" onClick={() => remove(riven.id)} onBlur={() => setConfirming(null)}>
                  {confirming === riven.id ? "Confirm delete" : "Delete"}
                </button>
              </div>
            </article>
          );
        })}
      </section>
    </div>
  );
};

export default RivenListView;
