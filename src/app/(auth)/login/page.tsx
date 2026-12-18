import type { Metadata } from "next";

import { LoginScreen } from "@/components/auth/LoginScreen";

export const metadata: Metadata = {
  title: "Sign in — GIRAFEX",
  description: "Sign in to your GIRAFEX account.",
};

export default function LoginPage() {
  return <LoginScreen />;
}
