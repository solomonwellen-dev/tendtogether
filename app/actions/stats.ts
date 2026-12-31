"use server";
import { redirect } from "next/navigation";
import { clientIp } from "@/lib/auth";
import { allow } from "@/lib/db";
import type { State } from "@/lib/form";
import { remember, rightPassword } from "@/lib/stats";
export async function openStats(_: State, f: FormData): Promise<State> {
  if (!(await allow(`stats:${await clientIp()}`, 8, 15))) return { error: "Too many tries. Wait 15 minutes and try again." };
  if (!rightPassword(String(f.get("password") ?? "").trim().slice(0, 200))) return { error: "That password isn’t right." };
  await remember();
  redirect("/stats");
}
