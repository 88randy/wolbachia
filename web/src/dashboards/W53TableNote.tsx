/** A muted second line under a table row header (partial week, no readings). */
export function W53TableNote({ children }: { children: string }) {
  return (
    <span className="block max-w-56 text-caption font-normal whitespace-normal text-ink-2">
      {children}
    </span>
  );
}
