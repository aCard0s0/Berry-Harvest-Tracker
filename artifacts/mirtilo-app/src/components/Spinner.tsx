export function Spinner({ className = "w-8 h-8" }: { className?: string }) {
  return (
    <div
      role="status"
      aria-label="A carregar"
      className={`border-[3px] border-primary/20 border-t-primary rounded-full animate-spin ${className}`}
    />
  );
}
