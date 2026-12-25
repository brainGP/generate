"use client";

/** One choice out of a few, as a segmented control that also works with the arrow keys. */
export function Choice<T extends string>({ label, value, options, onChange, className = "track", tour }: {
  label: string; value: T; options: readonly { id: T; name: string; title?: string }[]; onChange: (v: T) => void; className?: string; tour?: string;
}) {
  const keys = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const by = e.key === "ArrowRight" || e.key === "ArrowDown" ? 1 : e.key === "ArrowLeft" || e.key === "ArrowUp" ? -1 : 0;
    if (!by) return;
    e.preventDefault(); e.stopPropagation();
    const i = (options.findIndex((o) => o.id === value) + by + options.length) % options.length;
    onChange(options[i].id);
    (e.currentTarget.children[i] as HTMLElement).focus();
  };
  return (
    <div className={className} data-tour={tour} role="radiogroup" aria-label={label} onKeyDown={keys}>
      {options.map((o) => <button key={o.id} role="radio" aria-checked={o.id === value} tabIndex={o.id === value ? 0 : -1} title={o.title} onClick={() => onChange(o.id)}>{o.name}</button>)}
    </div>
  );
}
