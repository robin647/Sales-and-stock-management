import { useEffect, useRef } from "react";
import { useTheme } from "../context/ThemeContext";

const options = [
  ["light", "Light"],
  ["dark", "Dark"],
  ["system", "System"],
];

export default function ThemeSelect({ floating = false }) {
  const { theme, preference, setPreference } = useTheme();
  const control = useRef(null);
  const trigger = useRef(null);

  useEffect(() => {
    function closeOutside(event) {
      if (control.current?.open && !control.current.contains(event.target)) {
        control.current.open = false;
      }
    }
    document.addEventListener("pointerdown", closeOutside);
    document.addEventListener("focusin", closeOutside);
    return () => {
      document.removeEventListener("pointerdown", closeOutside);
      document.removeEventListener("focusin", closeOutside);
    };
  }, []);

  function closeAndFocus() {
    control.current.open = false;
    trigger.current.focus();
  }

  return <details ref={control} className={floating ? "theme-control theme-control-floating" : "theme-control"}
    onKeyDown={event => {
      if (event.key === "Escape" && control.current.open) {
        event.stopPropagation();
        closeAndFocus();
      }
    }}>
    <summary ref={trigger} aria-label={`Appearance: ${preference}`} title="Appearance">
      <span aria-hidden="true">{theme === "dark" ? "☼" : "◐"}</span>
    </summary>
    <div className="theme-options" role="group" aria-label="Appearance">
      {options.map(([value, label]) => <button key={value} type="button"
        aria-pressed={preference === value} onClick={() => {
          setPreference(value);
          closeAndFocus();
        }}>{label}</button>)}
    </div>
  </details>;
}
