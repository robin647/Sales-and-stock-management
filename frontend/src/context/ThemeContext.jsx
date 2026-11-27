import { createContext, useContext, useEffect, useState } from "react";

const ThemeContext = createContext(null);
const systemQuery = "(prefers-color-scheme: dark)";
const themes = ["system", "light", "dark"];

export function ThemeProvider({ children }) {
  const [preference, setPreference] = useState(() => {
    try {
      const saved = localStorage.getItem("theme-preference");
      if (themes.includes(saved)) return saved;
      return localStorage.getItem("theme") === "dark" ? "dark" : "system";
    } catch {
      return "system";
    }
  });
  const [systemDark, setSystemDark] = useState(() => window.matchMedia(systemQuery).matches);
  const theme = preference === "system" ? (systemDark ? "dark" : "light") : preference;

  useEffect(() => {
    const query = window.matchMedia(systemQuery);
    function update() { setSystemDark(query.matches); }
    query.addEventListener("change", update);
    update();
    return () => query.removeEventListener("change", update);
  }, []);

  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
    try { localStorage.setItem("theme-preference", preference); } catch { /* Session preference still applies. */ }
  }, [theme, preference]);

  return <ThemeContext.Provider value={{ theme, preference, setPreference }}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  return useContext(ThemeContext);
}
