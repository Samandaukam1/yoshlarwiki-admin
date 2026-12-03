export function readablePostError(message: string) {
  if (/Post rasmi yaratilmadi|Profil maʼlumotlarini toʻliq yuklab boʻlmadi|Saqlangan post matnini yuklab boʻlmadi|Post matni.*1024/i.test(message)) return message;
  if (/not enough rights|administrator|CHAT_ADMIN_REQUIRED|edit.*forbidden|bot.*admin/i.test(message)) {
    return "Telegram posti yangilanmadi. Botga kanalda xabarlarni tahrirlash huquqini bering.";
  }
  if (/message.*not found|message_id|havolasi topilmadi/i.test(message)) {
    return "Telegram’dagi eski post topilmadi. Post oʻchirilmaganini va saqlangan havolani tekshiring.";
  }
  if (/can't be edited|cannot be edited/i.test(message)) {
    return "Telegram bu postni tahrirlashga ruxsat bermadi. Post shu bot orqali yuborilganini tekshiring.";
  }
  if (/too many requests|retry after|429/i.test(message)) {
    return "Telegram vaqtincha soʻrovlarni chekladi. Biroz kutib qayta saqlang.";
  }
  if (/Bot ulanmagan|kanal kiritilmagan/i.test(message)) {
    return "Telegram bot yoki kanal sozlanmagan. Telegram bot boʻlimidagi ulanishni tekshiring.";
  }
  return "Telegram posti yangilanmadi. Bot ulanishi, kanal va tahrirlash huquqini tekshirib, qayta saqlang.";
}
