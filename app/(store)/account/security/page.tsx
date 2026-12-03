import { AccountHeader } from "@/components/store/AccountHeader";
import { requireUser } from "@/lib/auth";
import { signOutEverywhere } from "../actions";
import { ChangePasswordForm, TwoFactorPanel } from "./SecurityForms";
import { getT } from "@/lib/prefs";

export async function generateMetadata() {
  const t = await getT();
  return { title: t("account.title.security") };
}

export default async function SecurityPage({ searchParams }: { searchParams: Promise<{ setup?: string }> }) {
  const user = await requireUser("/account/security");
  const t = await getT();
  const { setup } = await searchParams;
  const isAdmin = user.role === "ADMIN";

  const section = "grid gap-8 border-t border-ink/15 py-12 md:grid-cols-[320px_1fr] md:gap-16";

  return (
    <div className="mx-auto max-w-[1200px] px-5 pb-12 pt-10 md:px-10">
      <AccountHeader firstName={user.name.split(" ")[0]} email={user.email} active="security" />

      {setup === "required" && isAdmin && !user.totpEnabled && (
        <p className="alert-error mb-8">{t("account.sec.adminRequired")}</p>
      )}
      {isAdmin && user.totpEnabled && !user.mfa && (
        <p className="alert-error mb-8">{t("account.sec.adminSignBack")}</p>
      )}

      <section className={section}>
        <div className="space-y-3">
          <p className="font-mono text-xs text-maroon">01</p>
          <h2 className="text-4xl">{t("account.sec.2fa")}</h2>
          <span className={`inline-flex items-center gap-1.5 px-2 py-1 font-mono text-[10px] tracking-[0.1em] uppercase ${user.totpEnabled ? "bg-teal-soft text-teal" : "bg-sand text-muted"}`}>
            <span className="h-1 w-1 rounded-full bg-current" aria-hidden />
            {user.totpEnabled ? t("account.sec.on") : t("account.sec.off")}
          </span>
        </div>
        <div className="space-y-6">
          <p className="max-w-xl text-muted">{t("account.sec.2faBody")}</p>
          <TwoFactorPanel enabled={user.totpEnabled} isAdmin={isAdmin} mfa={user.mfa} />
        </div>
      </section>

      <section className={section}>
        <div className="space-y-3">
          <p className="font-mono text-xs text-maroon">02</p>
          <h2 className="text-4xl">{t("account.password")}</h2>
        </div>
        <ChangePasswordForm />
      </section>

      <section className={`${section} border-b`}>
        <div className="space-y-3">
          <p className="font-mono text-xs text-maroon">03</p>
          <h2 className="text-4xl">{t("account.sec.sessions")}</h2>
        </div>
        <div className="space-y-5">
          <p className="max-w-xl text-muted">{t("account.sec.sessionsBody")}</p>
          <form action={signOutEverywhere}><button className="btn btn-outline btn-sm">{t("account.sec.signOutAll")}</button></form>
        </div>
      </section>
    </div>
  );
}
