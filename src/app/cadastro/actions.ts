"use server";

import { headers } from "next/headers";
import { requestSignup, type SignupInput, type SignupResult } from "@/lib/signup";

/** Formulário público "Gostaria de receber o calendário e avisos por e-mail?". */
export async function submitSignup(input: SignupInput): Promise<SignupResult> {
  const h = await headers();
  const ip = (h.get("x-forwarded-for") ?? "").split(",")[0].trim() || h.get("x-real-ip") || "";
  return requestSignup(input, ip);
}
