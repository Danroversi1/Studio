// Next.js 16 proxy (formerly middleware): refreshes the Supabase session cookie and sends
// signed-out visitors to /login. This is a convenience only — authorization is enforced
// by the database (RLS + trusted functions) on every request.
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

export async function proxy(request: NextRequest) {
  // A password-reset email can bring the person back to any page (Supabase falls back to the
  // site's main address when the reset page isn't on its allowed list). Wherever the one-time
  // code lands, hand it to the reset callback so it is used before it expires.
  const path = request.nextUrl.pathname;
  if (
    request.nextUrl.searchParams.has("code") &&
    !path.startsWith("/api/") &&
    path !== "/login/reset/callback"
  ) {
    const url = request.nextUrl.clone();
    url.pathname = "/login/reset/callback";
    return NextResponse.redirect(url);
  }

  let response = NextResponse.next({ request });
  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) => response.cookies.set(name, value, options));
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const isPublic = request.nextUrl.pathname.startsWith("/login");
  if (!user && !isPublic && !request.nextUrl.pathname.startsWith("/api/")) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "";
    return NextResponse.redirect(url);
  }
  return response;
}

export const config = {
  // dev-storage URLs carry their own signature and are excluded; so are the slide images
  // Instagram fetches while a post is being published (a long random token in the address).
  // vendor/ holds public open-source files (the VTracer worker), served as-is.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/dev-storage|api/ticker-slide|vendor/).*)"],
};
