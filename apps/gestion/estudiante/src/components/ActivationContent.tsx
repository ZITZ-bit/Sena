"use client";

import { useSearchParams } from "next/navigation";
import { AccountActivationPage } from "@sena/auth";
import {
  activateAccount,
  getActivationDetails,
} from "@/lib/auth";
import { loginUrl } from "@/lib/urls";

export default function ActivationContent() {
  const searchParams = useSearchParams();
  const token = searchParams.get("token") ?? "";

  return (
    <AccountActivationPage
      token={token}
      loginUrl={loginUrl}
      onLoadAccount={getActivationDetails}
      onActivate={activateAccount}
    />
  );
}
