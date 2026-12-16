import styles from "./NeuronGlyph.module.css";

export function NeuronGlyph() {
  return <img className={styles.glyph} src="/neuron.png" width="24" height="24"
    decoding="async" alt="" aria-hidden="true"/>;
}

// Some touch browsers defer :active until release. Give immediate feedback
// without capturing the gesture, preventing scroll or rerendering the balance.
export function touchNeuron(event: React.PointerEvent<HTMLElement>) {
  if (event.pointerType !== "touch" || !event.isPrimary ||
      !window.matchMedia("(prefers-reduced-motion: no-preference)").matches) return;
  const icon = event.currentTarget.querySelector(`.${styles.glyph}`);
  icon?.animate?.(
    [{ transform:"scale(1)" }, { transform:"scale(.9)", offset:.18 }, { transform:"scale(1.07)", offset:.55 }, { transform:"scale(1)" }],
    { duration:410, easing:"ease-out" },
  );
}
