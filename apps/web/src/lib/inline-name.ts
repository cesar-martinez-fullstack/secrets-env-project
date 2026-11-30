import { shallowRef } from 'vue';

export type InlineTrigger = 'enter' | 'blur';

export interface InlineResult {
  saved: boolean;
  /** Solo con el teclado se devuelve el foco al elemento; al salir del campo ya está en otro sitio. */
  byKeyboard: boolean;
}

export interface InlineNameOptions {
  initial: string;
  save: (name: string, trigger: InlineTrigger) => Promise<unknown>;
  done: (result: InlineResult) => void;
  describe: (error: unknown) => string;
}

type Attempt = { saved: true } | { saved: false; failure: unknown };

async function attempt(save: () => Promise<unknown>): Promise<Attempt> {
  try {
    await save();
    return { saved: true };
  } catch (failure) {
    return { saved: false, failure };
  }
}

/** Reglas de la edición en línea de un nombre, como en el explorador de VS Code. */
export function createInlineName({ initial, save, done, describe }: InlineNameOptions) {
  const error = shallowRef('');
  let busy = false;
  let finished = false;

  function finish(result: InlineResult): void {
    finished = true;
    done(result);
  }

  async function confirm(draft: string, trigger: InlineTrigger): Promise<void> {
    if (busy || finished) return;
    const byKeyboard = trigger === 'enter';
    const name = draft.trim();
    if (name === '' || name === initial) return finish({ saved: false, byKeyboard });
    busy = true;
    const result = await attempt(() => save(name, trigger));
    busy = false;
    // Si el foco ya se fue, dejar el campo abierto atraparía a quien quiere hacer otra cosa.
    if (result.saved || !byKeyboard) finish({ saved: result.saved, byKeyboard });
    else error.value = describe(result.failure);
  }

  return {
    confirm,
    cancel(): void {
      if (!busy && !finished) finish({ saved: false, byKeyboard: true });
    },
    edited: (): void => void (error.value = ''),
    error: (): string => error.value,
  };
}
