import type { Metadata } from "next";
import { AlertTriangle, CheckCircle2, ExternalLink, Link2, Unplug, Users } from "lucide-react";

import { disconnectInstagramAction } from "./actions";
import { MetaAppForm } from "./app-form";
import { CopyText } from "./copy-text";
import { InstagramIcon } from "@/components/social-icons";
import { btn, ButtonLink, Card, CardTitle, formatDateTime, PageHeader } from "@/components/ui";
import { canWrite, requireAdmin } from "@/lib/auth";
import { checkInstagramHealth, getInstagramStatus, getPublishingQuota } from "@/lib/instagram";
import { adminBaseUrl } from "@/lib/telegram";

export const metadata: Metadata = { title: "Instagram" };
export const dynamic = "force-dynamic";

const ERRORS: Record<string, string> = {
  ruxsat: "Sizda bu amal uchun ruxsat yoʻq.",
  sozlanmagan: "Avval 1-qadamda Meta App ID va App Secret'ni kiriting.",
  bekor: "Ulash bekor qilindi.",
  muddati: "Ulash oynasi eskirgan. Qaytadan bosing.",
  ulanmadi: "Instagram ulanmadi.",
};

export default async function InstagramPage(props: PageProps<"/instagram">) {
  const admin = await requireAdmin();
  const writable = canWrite(admin);
  const params = await props.searchParams;
  const xato = typeof params.xato === "string" ? params.xato : "";
  const sabab = typeof params.sabab === "string" ? params.sabab : "";
  const ulandi = params.ulandi === "1";

  await checkInstagramHealth().catch(() => undefined);
  const status = await getInstagramStatus();
  const quota = status.connected ? await getPublishingQuota() : null;
  const base = await adminBaseUrl();
  const callbackUrl = `${base}/api/instagram/callback`;
  const domain = new URL(base).hostname;

  return (
    <>
      <PageHeader
        title="Instagram"
        description="Akkauntni shu yerda ulang — keyin Nomzodlar boʻlimidagi «Collab» tugmasi postni Instagramga avtomatik joylaydi."
      >
        <ButtonLink href="/nomzodlar" variant="secondary">
          <Users className="size-4" /> Nomzodlar
        </ButtonLink>
      </PageHeader>

      <div className="mt-7 space-y-5">
        {ulandi ? <Notice tone="success">Instagram muvaffaqiyatli ulandi.</Notice> : null}
        {xato ? (
          <Notice tone="danger">
            {ERRORS[xato] ?? "Xatolik yuz berdi."} {sabab}
          </Notice>
        ) : null}
        {status.tableMissing ? (
          <Notice tone="danger">
            Bazada Instagram jadvali yoʻq. Supabase → SQL Editor’da «admin 2.0.sql» faylini ishga tushiring.
          </Notice>
        ) : null}

        {/* ------------------------------------------------------------ */}
        {/* Holat                                                        */}
        {/* ------------------------------------------------------------ */}
        {status.connected ? (
          <Card>
            <CardTitle>Ulangan akkaunt</CardTitle>
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center">
              <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-accent-soft text-accent-soft-fg">
                <InstagramIcon className="size-6" />
              </span>
              <div className="min-w-0 flex-1">
                <p className="flex items-center gap-1.5 text-[15px] font-bold text-ink">
                  <CheckCircle2 className="size-4 text-success" /> @{status.username}
                </p>
                <p className="mt-0.5 text-[13px] text-ink-2">
                  Facebook sahifa: {status.pageName ?? "—"} · ulangan: {formatDateTime(status.connectedAt)}
                </p>
                {quota ? (
                  <p className="mt-0.5 text-[13px] text-ink-3">
                    Soʻnggi 24 soatda API orqali {quota.used} / {quota.total} ta post joylangan.
                  </p>
                ) : null}
              </div>
              <div className="flex flex-wrap gap-2">
                <a
                  href={`https://instagram.com/${status.username ?? ""}`}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={btn("secondary", "sm")}
                >
                  <ExternalLink className="size-4" /> Ochish
                </a>
                {writable ? (
                  <form action={disconnectInstagramAction}>
                    <button type="submit" className={btn("ghost", "sm")}>
                      <Unplug className="size-4" /> Uzish
                    </button>
                  </form>
                ) : null}
              </div>
            </div>
          </Card>
        ) : null}

        {/* ------------------------------------------------------------ */}
        {/* 1-qadam: Meta ilova                                          */}
        {/* ------------------------------------------------------------ */}
        <Card>
          <CardTitle>
            <Step n={1} done={status.configured} /> Meta ilova (App ID va App Secret)
          </CardTitle>

          {writable ? (
            <MetaAppForm appId={status.appFromEnv ? null : status.appId} hasSecret={status.appSecretSaved} />
          ) : (
            <p className="text-[13.5px] text-ink-2">Kalitlarni faqat administrator kirita oladi.</p>
          )}
          {status.appFromEnv ? (
            <p className="mt-3 text-[12.5px] text-ink-3">
              Hozir Vercel’dagi META_APP_ID / META_APP_SECRET ishlatilmoqda. Shu yerda kiritsangiz — paneldagisi ishlatiladi.
            </p>
          ) : null}

          <details className="group mt-5 rounded-[12px] border border-line bg-surface-2 p-4" open={!status.configured}>
            <summary className="cursor-pointer text-[13.5px] font-bold text-ink">
              App ID va App Secret’ni qayerdan olaman? (bir marta, ~10 daqiqa)
            </summary>

            <ol className="mt-4 space-y-4 text-[13.5px] leading-relaxed text-ink-2">
              <Li n="1" title="Instagram akkauntni tayyorlang">
                Telefonda Instagram → Sozlamalar → <b>Akkaunt turi va vositalar</b> →{" "}
                <b>Professional akkauntga oʻtish</b> (Business yoki Creator). Keyin akkauntni{" "}
                <b>Facebook sahifa</b>ga bogʻlang: Instagram → Profilni tahrirlash → <b>Sahifa</b> → Facebook sahifani
                tanlang (sahifa boʻlmasa — oʻsha yerda yangisini yarating).
              </Li>
              <Li n="2" title="Meta developer akkaunt">
                <Ext href="https://developers.facebook.com">developers.facebook.com</Ext> ga Facebook akkauntingiz bilan
                kiring. «Get Started» chiqsa — bosing va telefon/email’ni tasdiqlang.
              </Li>
              <Li n="3" title="Ilova yarating">
                <Ext href="https://developers.facebook.com/apps">My Apps</Ext> → <b>Create App</b>. Nomi: masalan{" "}
                «YoshlarWiki Admin». Foydalanish turi (use case) soʻralsa — Facebook sahifa / Instagram kontentini
                boshqarish bilan bogʻliq variantni, ilova turi soʻralsa — <b>Business</b>ni tanlang. Business portfolio
                soʻralsa — oʻzingiznikini tanlang yoki yangisini oching.
              </Li>
              <Li n="4" title="Mahsulotlarni qoʻshing">
                Ilova panelida (Dashboard yoki «Add product») <b>Facebook Login for Business</b> va{" "}
                <b>Instagram</b> (Instagram Graph API) ni qoʻshing (<b>Set up</b>).
              </Li>
              <Li n="5" title="Redirect manzilini kiriting">
                <b>Facebook Login → Settings</b> → <b>Valid OAuth Redirect URIs</b> maydoniga aynan shuni qoʻying va{" "}
                <b>Save changes</b>:
                <CopyText text={callbackUrl} />
                <b>App settings → Basic → App domains</b> maydoniga esa: <CopyText text={domain} inline />
              </Li>
              <Li n="6" title="App ID va App Secret'ni oling">
                Chap menyu → <b>App settings → Basic</b>. Tepadagi <b>App ID</b> (raqamlar) ni nusxalang. Yonidagi{" "}
                <b>App Secret</b> → <b>Show</b> → Facebook parolingiz → chiqqan 32 belgili kalitni nusxalang. Ikkalasini
                yuqoridagi maydonlarga qoʻyib <b>Saqlash</b>ni bosing — panel kalitlarni Meta’da tekshirib saqlaydi.
              </Li>
              <Li n="7" title="Ilova rejimi">
                Ilova <b>Development</b> rejimida qolsa ham boʻladi — siz ilova egasi boʻlganingiz uchun oʻz akkauntingizni
                ulay olasiz, Meta tekshiruvi (App Review) shart emas. Facebook akkauntingiz ilovada <b>Administrator</b>{" "}
                boʻlishi kerak (ilovani oʻzingiz yaratgan boʻlsangiz — avtomatik shunday).
              </Li>
            </ol>

            <p className="mt-4 rounded-[10px] bg-warning-soft px-3 py-2 text-[12.5px] text-warning">
              App Secret — parol kabi maxfiy. Uni faqat shu panelga kiriting, hech kimga yubormang. Meta menyu nomlarini
              vaqti-vaqti bilan oʻzgartiradi — tugma nomi biroz boshqacha boʻlishi mumkin.
            </p>
          </details>
        </Card>

        {/* ------------------------------------------------------------ */}
        {/* 2-qadam: Ulash                                               */}
        {/* ------------------------------------------------------------ */}
        <Card>
          <CardTitle>
            <Step n={2} done={status.connected} /> Instagram’ni ulash
          </CardTitle>

          {status.lastError && !status.connected ? (
            <Notice tone="danger">
              <AlertTriangle className="mr-1 -mt-0.5 inline size-4" />
              {status.lastError}
            </Notice>
          ) : null}

          <p className="mt-3 text-[13.5px] leading-relaxed text-ink-2">
            Tugmani bosing → Facebook oynasi ochiladi → Instagram bogʻlangan Facebook akkauntingiz bilan kiring →{" "}
            <b>Facebook sahifangiz</b> va <b>Instagram akkauntingiz</b>ni belgilang → <b>Ruxsat berish</b>. Login va parol
            faqat Meta sahifasida kiritiladi, panelda saqlanmaydi.
          </p>

          {writable ? (
            <div className="mt-4">
              {status.configured ? (
                // Tashqi (Meta) sahifaga yo'naltiruvchi API marshruti — oddiy <a>.
                <a href="/api/instagram/connect" className={btn(status.connected ? "secondary" : "primary", "md")}>
                  <Link2 className="size-4" />
                  {status.connected ? "Boshqa akkauntni ulash" : status.lastError ? "Qayta ulash" : "Instagram'ni ulash"}
                </a>
              ) : (
                <span className={btn("primary", "md", "pointer-events-none opacity-50")}>
                  <Link2 className="size-4" /> Avval 1-qadamni bajaring
                </span>
              )}
            </div>
          ) : null}

          <p className="mt-4 text-[12.5px] leading-relaxed text-ink-3">
            Ulanish oʻzi uzilmaydi. Faqat Facebook/Instagram paroli oʻzgarsa, ruxsat olib tashlansa yoki akkaunt oddiy
            akkauntga qaytarilsa — shu yerda «Instagram uzildi» chiqadi va qayta ulaysiz.
          </p>
        </Card>

        {/* ------------------------------------------------------------ */}
        {/* 3-qadam: Collab                                              */}
        {/* ------------------------------------------------------------ */}
        <Card>
          <CardTitle>
            <Step n={3} done={false} /> Postni joylash (Collab)
          </CardTitle>
          <ul className="list-disc space-y-1.5 pl-5 text-[13.5px] leading-relaxed text-ink-2">
            <li>Nomzodlar boʻlimida nashr etilgan nomzod qatoridagi «Collab» tugmasini bosing.</li>
            <li>Nomzodning Instagram nikini yozing (anketadan oʻzi yozilib turadi) va joylashni bosing.</li>
            <li>Nik boʻsh qolsa — post collabsiz, faqat sizning sahifangizga chiqadi.</li>
            <li>Rasm — Telegram postdagi rasm, matn — Telegram post matni; ostida «aktualdagi Ariza qoldirish» taklifi.</li>
            <li>Nomzod collab taklifini oʻz Instagramida qabul qilishi kerak — shundan soʻng post uning sahifasida ham chiqadi.</li>
          </ul>
        </Card>
      </div>
    </>
  );
}

function Step({ n, done }: { n: number; done: boolean }) {
  return (
    <span
      className={`mr-2 inline-grid size-6 place-items-center rounded-full align-middle text-[12px] font-bold ${
        done ? "bg-success text-white" : "bg-accent-soft text-accent-soft-fg"
      }`}
    >
      {done ? "✓" : n}
    </span>
  );
}

function Li({ n, title, children }: { n: string; title: string; children: React.ReactNode }) {
  return (
    <li className="flex gap-3">
      <span className="mt-0.5 grid size-6 shrink-0 place-items-center rounded-full bg-surface text-[12px] font-bold text-ink ring-1 ring-line">
        {n}
      </span>
      <div className="min-w-0">
        <p className="font-semibold text-ink">{title}</p>
        <div className="mt-0.5">{children}</div>
      </div>
    </li>
  );
}

function Ext({ href, children }: { href: string; children: React.ReactNode }) {
  return (
    <a href={href} target="_blank" rel="noopener noreferrer" className="font-medium text-accent-text hover:underline">
      {children}
    </a>
  );
}

function Notice({ tone, children }: { tone: "success" | "danger" | "warning"; children: React.ReactNode }) {
  const cls = {
    success: "border-success/30 bg-success-soft text-success",
    danger: "border-danger/30 bg-danger-soft text-danger",
    warning: "border-warning/30 bg-warning-soft text-warning",
  }[tone];
  return <div className={`rounded-card border px-4 py-3 text-[13.5px] font-medium ${cls}`}>{children}</div>;
}
