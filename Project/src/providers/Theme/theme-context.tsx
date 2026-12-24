/**
 * @domain Integration / Providers / Theme
 * @status activo
 */
import { type ReactNode, useContext, useLayoutEffect, useState } from "react";
import { DEFAULT_THEME, isThemeId, ThemeContext, type ThemeId } from "./theme-base";

const STORAGE_KEY = "themeColor";

function readSavedTheme(): ThemeId {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (isThemeId(saved)) return saved;
  } catch (e) {
    console.debug("ThemeProvider: fail reading the saved theme", e);
  }
  return DEFAULT_THEME;
}

export const ThemeProvider = ({ children }: { children: ReactNode }) => {
  const [theme, setTheme] = useState<ThemeId>(readSavedTheme);

  const changeTheme = (next: ThemeId) => {
    setTheme(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch (e) {
      console.debug("ThemeProvider: fail saving the theme", e);
    }
  };

  useLayoutEffect(() => {
    const { classList } = document.documentElement;
    classList.add(`theme-${theme}`);
    return () => classList.remove(`theme-${theme}`);
  }, [theme]);

  return <ThemeContext.Provider value={{ theme, changeTheme }}>{children}</ThemeContext.Provider>;
};

export const useTheme = () => {
  const context = useContext(ThemeContext);
  if (!context) {
    throw new Error("useTheme must be used within a ThemeProvider");
  }
  return context;
};
