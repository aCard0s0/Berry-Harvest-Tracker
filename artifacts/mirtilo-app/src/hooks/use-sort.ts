import { useCallback, useState } from "react";
import type { SortDir } from "@/lib/search";

export type SortState<K extends string> = { key: K; dir: SortDir };

/**
 * Column sort state for a table. Clicking the active column flips the
 * direction; clicking another column starts from that column's natural
 * direction (numbers usually "desc", names "asc").
 */
export function useSort<K extends string>(initial: SortState<K>, defaultDirs?: Partial<Record<K, SortDir>>) {
  const [sort, setSort] = useState<SortState<K>>(initial);
  const toggle = useCallback(
    (key: K) =>
      setSort(prev =>
        prev.key === key
          ? { key, dir: prev.dir === "asc" ? "desc" : "asc" }
          : { key, dir: defaultDirs?.[key] ?? "desc" },
      ),
    // defaultDirs is expected to be a module-level constant
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );
  return { sort, toggle };
}
