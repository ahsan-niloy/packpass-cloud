import type { ReactNode } from "react";

/** The page area, with the same edges on every screen. */
export function Page({ children }: { children: ReactNode }) {
  return <main className="mx-auto max-w-260 px-gutter pt-8 pb-14">{children}</main>;
}
