export const QUALITY_ISSUES = ["CALIBRE", "PENDUNCULOS", "VERDE", "MOLE", "OUTROS"] as const;

export type QualityIssue = (typeof QUALITY_ISSUES)[number];

export const QUALITY_LABELS: Record<QualityIssue, string> = {
  CALIBRE: "Calibre",
  PENDUNCULOS: "Pedúnculos",
  VERDE: "Verde",
  MOLE: "Mole",
  OUTROS: "Outros",
};

export const QUALITY_SHORT: Record<QualityIssue, string> = {
  CALIBRE: "C",
  PENDUNCULOS: "P",
  VERDE: "V",
  MOLE: "M",
  OUTROS: "O",
};

export const QUALITY_CHIP_CLASS: Record<QualityIssue, string> = {
  CALIBRE: "bg-blue-100 text-blue-800 border-blue-300",
  PENDUNCULOS: "bg-amber-100 text-amber-800 border-amber-300",
  VERDE: "bg-emerald-100 text-emerald-800 border-emerald-300",
  MOLE: "bg-orange-100 text-orange-800 border-orange-300",
  OUTROS: "bg-slate-200 text-slate-800 border-slate-300",
};

export function isQualityIssue(value: string): value is QualityIssue {
  return (QUALITY_ISSUES as readonly string[]).includes(value);
}
