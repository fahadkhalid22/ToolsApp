import { NextResponse, type NextRequest } from "next/server";

import { createClient } from "@/lib/supabase/server";

function safeNextPath(value: string | null) {
  if (!value || !value.startsWith("/") || value.startsWith("//")) return "/";
  return value;
}

export async function GET(request: NextRequest) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const next = safeNextPath(searchParams.get("next"));
  const state = searchParams.get("state");

  if (code) {
    const supabase = await createClient();
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    if (!error) {
      const destination = new URL(next, origin);
      if (state === "verified" && next === "/verify-email") {
        destination.searchParams.set("state", "verified");
      }
      return NextResponse.redirect(destination);
    }
  }

  const failure = new URL(next === "/reset-password" ? "/reset-password" : "/verify-email", origin);
  failure.searchParams.set("state", "invalid");
  return NextResponse.redirect(failure);
}
