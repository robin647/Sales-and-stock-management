import HeaderDropdown from "./HeaderDropdown";
import { useTheme } from "../context/ThemeContext";

const options = [
  ["light", "Light"],
  ["dark", "Dark"],
  ["system", "System"],
];

export default function ThemeSelect({ floating = false }) {
  const { theme, preference, setPreference } = useTheme();

  return <HeaderDropdown label={`Appearance: ${preference}`} icon={theme === "dark" ? "☼" : "◐"} floating={floating}>
    {close => options.map(([value, label]) => <button key={value} type="button"
      aria-pressed={preference === value} onClick={() => {
        setPreference(value);
        close();
      }}>{label}</button>)}
  </HeaderDropdown>;
}
