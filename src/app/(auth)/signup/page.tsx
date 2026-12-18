import type { Metadata } from "next";

import { SignupScreen } from "@/components/auth/SignupScreen";

export const metadata: Metadata = {
  title: "Create an account — GIRAFEX",
  description: "Create your GIRAFEX account.",
};

export default function SignupPage() {
  return <SignupScreen />;
}
