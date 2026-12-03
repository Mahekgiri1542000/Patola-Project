import { RegisterForm } from "../AuthForms";
import { getT } from "@/lib/prefs";

export async function generateMetadata() {
  const t = await getT();
  return { title: t("account.createAccount") };
}

export default async function RegisterPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return <RegisterForm next={next} />;
}
