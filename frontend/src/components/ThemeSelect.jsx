import { useTheme } from "../context/ThemeContext";

export default function ThemeSelect({ floating = false }) {
  const { preference, setPreference } = useTheme();
  return <label className={floating ? "theme-control theme-control-floating" : "theme-control"}>
    <span className="sr-only">Appearance</span>
    <select value={preference} onChange={event => setPreference(event.target.value)}>
      <option value="system">System</option>
      <option value="light">Light</option>
      <option value="dark">Dark</option>
    </select>
  </label>;
}
