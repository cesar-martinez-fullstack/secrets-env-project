/**
 * Aplaza una acción hasta que se suelte el botón. Si algo desaparece mientras se está haciendo clic,
 * lo que hay debajo se desplaza y el clic cae en otro sitio o se pierde.
 */
export function createPointerGate(target: EventTarget) {
  let pressed = false;
  const releases = ['pointerup', 'pointercancel'] as const;
  const press = () => (pressed = true);
  const release = () => (pressed = false);
  const options = { capture: true };

  target.addEventListener('pointerdown', press, options);
  for (const type of releases) target.addEventListener(type, release, options);

  return {
    afterRelease(run: () => void): void {
      if (!pressed) return run();
      let done = false;
      const resume = () => {
        if (done) return;
        done = true;
        // «click» se despacha justo después de soltar: la acción va en la siguiente tarea.
        setTimeout(run, 0);
      };
      for (const type of releases) target.addEventListener(type, resume, { once: true });
    },
    dispose(): void {
      target.removeEventListener('pointerdown', press, options);
      for (const type of releases) target.removeEventListener(type, release, options);
    },
  };
}
