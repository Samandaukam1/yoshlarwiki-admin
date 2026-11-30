import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

import { SUPABASE_ANON_KEY, SUPABASE_URL } from "@/lib/config";

// /anketa — nomzodlar bir martalik havola orqali kiradi; /api/telegram, /api/ariza-bot — bot webhook'lari;
// /api/kabinet — saytdagi nomzod kabineti (o'z sessiya tokeni bilan himoyalangan).
// /hamkor/<slug> — hamkorning ommaviy ariza sahifasi, /api/hamkor-bot — hamkor boti webhook'i.
const PUBLIC_PATHS = [
  "/login",
  "/auth",
  "/anketa",
  "/hamkor",
  "/api/telegram",
  "/api/ariza-bot",
  "/api/hamkor-bot",
  "/api/kabinet",
];

/**
 * Har bir so'rovda Supabase sessiyasini yangilaydi va admin sahifalarini
 * server tomonida himoyalaydi. Sahifa ichidagi tekshiruvlar bundan tashqari
 * yana bir marta bajariladi (RLS uchinchi qatlam bo'lib turadi).
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  const supabase = createServerClient(
    SUPABASE_URL,
    SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          for (const { name, value } of cookiesToSet) {
            request.cookies.set(name, value);
          }
          response = NextResponse.next({ request });
          for (const { name, value, options } of cookiesToSet) {
            response.cookies.set(name, value, options);
          }
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.some(
    (path) => pathname === path || pathname.startsWith(`${path}/`),
  );

  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("keyingi", pathname);
    return NextResponse.redirect(url);
  }

  if (user && pathname === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/";
    url.search = "";
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: [
    /*
     * Statik fayllar va rasm optimizatsiyasidan tashqari barcha yo'llar.
     */
    "/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|ico)$).*)",
  ],
};
