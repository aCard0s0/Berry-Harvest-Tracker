import { Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

/** Compact search field with a clear button. Pair with `matchesQuery`. */
export function SearchInput({
  value,
  onChange,
  placeholder = "Pesquisar…",
  label = "Pesquisar",
  className,
  testId,
}: {
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  /** Accessible name; the field has no visible label. */
  label?: string;
  className?: string;
  testId?: string;
}) {
  return (
    <div className={cn("relative min-w-0", className)}>
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-muted-foreground pointer-events-none" />
      <input
        type="text"
        inputMode="search"
        enterKeyHint="search"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        value={value}
        onChange={e => onChange(e.target.value)}
        onKeyDown={e => { if (e.key === "Escape" && value) { e.stopPropagation(); onChange(""); } }}
        placeholder={placeholder}
        aria-label={label}
        data-testid={testId}
        className="w-full h-10 bg-muted/50 border border-transparent rounded-lg pl-9 pr-9 text-sm font-medium placeholder:font-normal focus:outline-none focus:bg-background focus:border-primary focus:ring-4 focus:ring-primary/10 transition-[background-color,border-color,box-shadow]"
      />
      {value && (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Limpar pesquisa"
          className="absolute right-1 top-1/2 -translate-y-1/2 p-2 rounded-md text-muted-foreground hover:text-foreground hover:bg-muted"
        >
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
