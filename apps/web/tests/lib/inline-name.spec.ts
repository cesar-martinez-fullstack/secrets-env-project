import { describe, expect, it, mock } from 'bun:test';
import { createInlineName, type InlineResult } from '../../src/lib/inline-name';

type Save = (name: string, trigger: string) => Promise<void>;

const rejects: Save = () => Promise.reject(new Error('Ya existe'));

const setup = (initial = '', behaviour: Save = () => Promise.resolve()) => {
  const save = mock(behaviour);
  const done = mock<(result: InlineResult) => void>();
  const describeError = (error: unknown) => (error as Error).message;
  const editor = createInlineName({ initial, save, done, describe: describeError });
  return { editor, save, done };
};

describe('createInlineName', () => {
  it('should save the trimmed name on Enter and finish', async () => {
    const { editor, save, done } = setup();
    await editor.confirm('  Hostinger  ', 'enter');

    expect(save).toHaveBeenCalledWith('Hostinger', 'enter');
    expect(done).toHaveBeenCalledWith({ saved: true, byKeyboard: true });
  });

  it.each([
    ['empty', '', ''],
    ['only spaces', '', '   '],
    ['unchanged', 'Alegra', ' Alegra '],
  ])('should cancel without saving when the name is %s', async (_case, initial, draft) => {
    const { editor, save, done } = setup(initial);
    await editor.confirm(draft, 'enter');

    expect(save).not.toHaveBeenCalled();
    expect(done).toHaveBeenCalledWith({ saved: false, byKeyboard: true });
  });

  it('should save when focus leaves a filled field, without taking the focus back', async () => {
    const { editor, save, done } = setup();
    await editor.confirm('Alegra', 'blur');

    expect(save).toHaveBeenCalledWith('Alegra', 'blur');

    expect(done).toHaveBeenCalledWith({ saved: true, byKeyboard: false });
  });

  it('should cancel on Escape and ignore the blur that follows', async () => {
    const { editor, save, done } = setup();
    editor.cancel();
    await editor.confirm('Alegra', 'blur');

    expect(save).not.toHaveBeenCalled();
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('should save only once when Enter is pressed twice and the field then loses focus', async () => {
    const { editor, save, done } = setup();
    await Promise.all([
      editor.confirm('Alegra', 'enter'),
      editor.confirm('Alegra', 'enter'),
      editor.confirm('Alegra', 'blur'),
    ]);

    expect(save).toHaveBeenCalledTimes(1);
    expect(done).toHaveBeenCalledTimes(1);
  });

  it('should keep editing and show the reason when Enter fails', async () => {
    const { editor, done } = setup('', (name, trigger) =>
      name === 'Repetida' ? rejects(name, trigger) : Promise.resolve(),
    );
    await editor.confirm('Repetida', 'enter');

    expect(editor.error()).toBe('Ya existe');
    expect(done).not.toHaveBeenCalled();

    await editor.confirm('Otra', 'enter');
    expect(done).toHaveBeenCalledWith({ saved: true, byKeyboard: true });
  });

  it('should give up when focus leaves a name that cannot be saved', async () => {
    const { editor, done } = setup('', rejects);
    await editor.confirm('Repetida', 'blur');

    expect(done).toHaveBeenCalledWith({ saved: false, byKeyboard: false });
  });

  it('should clear the error as soon as the name changes', async () => {
    const { editor } = setup('', rejects);
    await editor.confirm('Repetida', 'enter');
    editor.edited();

    expect(editor.error()).toBe('');
  });
});
