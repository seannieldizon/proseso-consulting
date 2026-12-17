import { CircleCheck, CircleX, TriangleAlert } from "lucide-react";
import type { ReactNode } from "react";

// Each tone has its own icon, so the status never depends on colour alone.
const TONES = {
  ok: { style: "bg-ok-soft text-ok", Icon: CircleCheck },
  warn: { style: "bg-warn-soft text-warn", Icon: TriangleAlert },
  bad: { style: "bg-bad-soft text-bad", Icon: CircleX },
};

export function Badge({ tone, children }: { tone: keyof typeof TONES; children: ReactNode }) {
  const { style, Icon } = TONES[tone];
  return (
    <span className={`inline-flex items-center gap-1.5 rounded px-2 py-1 text-xs font-medium ${style}`}>
      <Icon aria-hidden className="size-3.5 shrink-0" />
      {children}
    </span>
  );
}
