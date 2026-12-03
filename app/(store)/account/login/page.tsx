import { LoginForm } from "../AuthForms";
import { getT } from "@/lib/prefs";

export async function generateMetadata() {
  const t = await getT();
  return { title: t("account.signIn") };
}

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string }> }) {
  const { next } = await searchParams;
  return <LoginForm next={next} />;
}
