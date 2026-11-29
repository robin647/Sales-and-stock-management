import { useEffect, useRef } from "react";

export default function HeaderDropdown({ label, icon, floating = false, children }) {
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

  function close() {
    control.current.open = false;
    trigger.current.focus();
  }

  return <details ref={control} className={floating ? "header-dropdown header-dropdown-floating" : "header-dropdown"}
    onKeyDown={event => {
      if (event.key === "Escape" && control.current.open) {
        event.stopPropagation();
        close();
      }
    }}>
    <summary ref={trigger} aria-label={label} title={label}>
      <span aria-hidden="true">{icon}</span>
    </summary>
    <div className="header-dropdown-options" role="group" aria-label={label}>{children(close)}</div>
  </details>;
}
