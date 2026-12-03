import { cookies } from "next/headers";
import { redirect } from "next/navigation";
import { MFA_COOKIE } from "@/lib/session";
import { Verify2faForm } from "../AuthForms";
import { getT } from "@/lib/prefs";

export async function generateMetadata() {
  const t = await getT();
  return { title: t("account.title.verify") };
}

export default async function Verify2faPage() {
  if (!(await cookies()).has(MFA_COOKIE)) redirect("/account/login");
  return <Verify2faForm />;
}
