import type { Metadata } from "next";

import { ForgotPasswordScreen } from "@/components/auth/ForgotPasswordScreen";

export const metadata: Metadata = {
  title: "Reset your password — GIRAFEX",
  description: "Request a secure GIRAFEX password reset link.",
};

export default function ForgotPasswordPage() {
  return <ForgotPasswordScreen />;
}
