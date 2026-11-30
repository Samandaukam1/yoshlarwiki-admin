import { Check, TriangleAlert } from "lucide-react";

import type { HamkorResult } from "./types";

export function Feedback({ state }: { state: HamkorResult }) {
  if (state.status === "idle" || !state.message) return null;
  const error = state.status === "error";
  return (
    <p
      role={error ? "alert" : "status"}
      className={`mt-3 flex items-start gap-2.5 rounded-[10px] px-3.5 py-2.5 text-[13px] ${
        error ? "bg-danger-soft text-danger" : "bg-success-soft text-success"
      }`}
    >
      {error ? (
        <TriangleAlert className="mt-0.5 size-4 shrink-0" />
      ) : (
        <Check className="mt-0.5 size-4 shrink-0" strokeWidth={2.4} />
      )}
      <span className="[overflow-wrap:anywhere]">{state.message}</span>
    </p>
  );
}
