/** Hamkor bo'limi formalari holati ("use server" fayli obyekt eksport qila olmaydi). */
export type HamkorResult = {
  status: "idle" | "success" | "error";
  message: string;
  candidateId?: string;
};

export const idleHamkor: HamkorResult = { status: "idle", message: "" };
