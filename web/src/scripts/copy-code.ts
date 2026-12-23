const COPY_FEEDBACK_MS = 1800;

export function mountCopyButtons(root: ParentNode) {
  root.querySelectorAll<HTMLButtonElement>('[data-copy-code]').forEach((button) => {
    button.addEventListener('click', async () => {
      const code = button.closest('.code-block')?.querySelector('pre')?.textContent ?? '';
      try {
        await navigator.clipboard.writeText(code);
        button.textContent = 'Copied';
      } catch {
        button.textContent = 'Copy failed';
      }
      window.setTimeout(() => (button.textContent = 'Copy'), COPY_FEEDBACK_MS);
    });
  });
}
