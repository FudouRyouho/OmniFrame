import { useState } from "react";
import SearchField from "@shared/components/controls/SearchField";
import { THEMES } from "./theme-base";
import { useTheme } from "./theme-context";

const SWATCHES = ["--ui-bg", "--ui-primary", "--ui-secondary", "--ui-accent"];

const ThemeSelector = () => {
  const { theme, changeTheme } = useTheme();
  const [query, setQuery] = useState("");
  const matches = THEMES.filter(({ label }) => label.toLowerCase().includes(query.trim().toLowerCase()));

  return (
    <section aria-label="Theme" className="space-y-3">
      <SearchField label="Search themes" value={query} onChange={setQuery} />
      <div className="grid grid-cols-3 gap-2.5">
        {matches.map(({ id, label }) => {
          const isActive = id === theme;
          return (
            <button
              key={id}
              type="button"
              aria-pressed={isActive}
              onClick={() => changeTheme(id)}
              className={`relative flex flex-col items-center gap-2 overflow-hidden border bg-ui-shade/40 px-3 pt-4 pb-2 transition-colors ${
                isActive
                  ? "border-ui-accent text-ui-accent"
                  : "border-ui-primary/20 text-ui-primary hover:border-ui-primary hover:bg-ui-primary/10"
              }`}
            >
              {/* The game's emblems carry a wide transparent margin. */}
              <img src={`/assets/themes/${id}.png`} alt="" className="size-24 scale-150 object-contain" />
              <span className={`theme-${id} relative flex h-1 w-24`} aria-hidden="true">
                {SWATCHES.map((name) => (
                  <span key={name} className="flex-1" style={{ backgroundColor: `var(${name})` }} />
                ))}
              </span>
              <span className="relative text-sm">{label}</span>
            </button>
          );
        })}
      </div>
      {matches.length === 0 && <p className="text-sm text-ui-primary/70">No themes match "{query.trim()}"</p>}
    </section>
  );
};

export default ThemeSelector;
