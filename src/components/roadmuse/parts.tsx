import type { ReactNode } from "react";

export function toTop() {
  window.scrollTo({ top: 0, behavior: "smooth" });
}

export function Kicker({ children }: { children: string }) {
  return <p className="text-xs font-bold tracking-[0.17em] text-primary uppercase">{children}</p>;
}

export function Heading({ children }: { children: ReactNode }) {
  return (
    <h2 className="mt-3 text-[clamp(2.4rem,4.6vw,4.6rem)] leading-[1.05] font-bold tracking-[-0.06em] text-balance">
      {children}
    </h2>
  );
}

export function Serif({ children }: { children: string }) {
  return (
    <span className="pr-[0.08em] font-display font-normal tracking-[-0.04em] italic">
      {children}
    </span>
  );
}
