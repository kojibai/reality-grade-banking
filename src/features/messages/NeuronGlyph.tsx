import styles from "./NeuronGlyph.module.css";

export function NeuronGlyph() {
  return <svg className={styles.glyph} width="24" height="20" viewBox="0 0 32 26" fill="currentColor" aria-hidden="true">
    <path d="M3 12L10 4L23 5L29 15L20 22L7 21ZM10 4L15 13L23 5M3 12L15 13L29 15M7 21L15 13L20 22"
      fill="none" stroke="currentColor" strokeWidth="1.2" opacity=".6"/>
    <circle cx="3" cy="12" r="2"/><circle cx="23" cy="5" r="2"/><circle cx="7" cy="21" r="2"/>
    <g className={styles.tips}>
      <circle cx="10" cy="4" r="2.5"/><circle cx="29" cy="15" r="2"/><circle cx="20" cy="22" r="2.5"/>
    </g>
    <circle className={styles.hub} cx="15" cy="13" r="3.5"/>
  </svg>;
}

// Some touch browsers defer :active until release. Give immediate feedback
// without capturing the gesture, preventing scroll or rerendering the balance.
export function touchNeuron(event: React.PointerEvent<HTMLElement>) {
  if (event.pointerType !== "touch" || !event.isPrimary ||
      !window.matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
  const icon = event.currentTarget.querySelector("svg");
  icon?.animate?.(
    [{ transform:"scale(1)" }, { transform:"scale(.9)", offset:.18 }, { transform:"scale(1.07)", offset:.55 }, { transform:"scale(1)" }],
    { duration:410, easing:"ease-out" },
  );
}
