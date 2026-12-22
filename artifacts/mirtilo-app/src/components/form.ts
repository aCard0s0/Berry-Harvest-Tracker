/** Shared form styling so every modal and inline field looks and behaves alike. */
export const labelClass = "block text-xs font-bold uppercase tracking-wider text-muted-foreground mb-1.5";
export const inputClass =
  "w-full h-11 bg-background border border-border rounded-xl px-3.5 font-medium text-foreground transition-[border-color,box-shadow] focus:outline-none focus:border-primary focus:ring-4 focus:ring-primary/10";
export const buttonBase =
  "press inline-flex items-center justify-center gap-2 h-11 px-4 rounded-xl font-bold disabled:opacity-50 disabled:cursor-not-allowed";
export const buttonPrimary = `${buttonBase} bg-primary text-primary-foreground shadow-md shadow-primary/25 hover:shadow-lg hover:shadow-primary/30`;
export const buttonSecondary = `${buttonBase} bg-muted text-foreground hover:bg-muted/70`;
