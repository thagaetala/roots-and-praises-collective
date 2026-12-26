import { createContext, useContext, useMemo, type ReactNode } from "react";
import { relationHints, type ParentLink, type Person } from "@/lib/heritage-data";

const WhoIsWhoContext = createContext<ReadonlyMap<string, string>>(new Map());

/** Lets every person picker inside tell apart relatives who share a name. */
export function WhoIsWho({
  people,
  parentLinks,
  children,
}: {
  people: Person[];
  parentLinks: ParentLink[];
  children: ReactNode;
}) {
  const hints = useMemo(() => relationHints(people, parentLinks), [people, parentLinks]);
  return <WhoIsWhoContext.Provider value={hints}>{children}</WhoIsWhoContext.Provider>;
}

/** "child of …" or "parent of …" for relatives a name and birth year alone would not identify. */
export const useWhoIsWho = () => useContext(WhoIsWhoContext);
