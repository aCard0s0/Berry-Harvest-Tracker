export function Spinner({ className = "w-8 h-8" }: { className?: string }) {
  return (
    <div
      role="status"
      aria-label="A carregar"
      className={`border-4 border-primary/30 border-t-primary rounded-full animate-spin ${className}`}
    />
  );
}
