import { createContext } from "react";

/** The game's themes. Their colors live in `styles/themes.css`, one `.theme-<id>` class each. */
export const THEMES = [
  { id: "baruuk", label: "Baruuk" },
  { id: "conquera", label: "Conquera" },
  { id: "corpus", label: "Corpus" },
  { id: "dark-lotus", label: "Dark Lotus" },
  { id: "deadlock", label: "Deadlock" },
  { id: "drippy", label: "Drippy" },
  { id: "equinox", label: "Equinox" },
  { id: "fortuna", label: "Fortuna" },
  { id: "grineer", label: "Grineer" },
  { id: "high-contrast", label: "High Contrast" },
  { id: "legacy", label: "Legacy" },
  { id: "lotus", label: "Lotus" },
  { id: "lunar-renewal", label: "Lunar Renewal" },
  { id: "nidus", label: "Nidus" },
  { id: "orokin", label: "Orokin" },
  { id: "pom-2", label: "POM-2" },
  { id: "stalker", label: "Stalker" },
  { id: "tenno", label: "Tenno" },
  { id: "vitruvian", label: "Vitruvian" },
  { id: "zephyr-harrier", label: "Zephyr Harrier" },
] as const;

export type ThemeId = (typeof THEMES)[number]["id"];

export const DEFAULT_THEME: ThemeId = "fortuna";

export const isThemeId = (value: unknown): value is ThemeId =>
  THEMES.some(({ id }) => id === value);

export type ThemeContextType = {
  theme: ThemeId;
  changeTheme: (theme: ThemeId) => void;
};

export const ThemeContext = createContext<ThemeContextType | null>(null);
