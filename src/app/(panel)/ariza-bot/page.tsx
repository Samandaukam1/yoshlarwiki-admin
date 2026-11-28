import { redirect } from "next/navigation";

/** Ariza boshqaruv bot endi «Telegram bot» bo'limida. */
export default function ArizaBotPage() {
  redirect("/bot?bot=ariza");
}
