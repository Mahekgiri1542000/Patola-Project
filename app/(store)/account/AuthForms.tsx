"use client";

import Link from "next/link";
import { useActionState, useEffect, useRef, useState } from "react";
import gsap from "gsap";
import { PatolaArt } from "@/components/PatolaArt";
import { Field, PasswordField } from "@/components/forms/Field";
import { usePrefs } from "@/components/prefs/PrefsProvider";
import { loginAction, registerAction, verify2faAction, type FormState } from "./actions";

type Mode = "login" | "register";

// The diagonal panel's outline in each state. Same number of points in the same
// order, so GSAP can morph between them: right side → whole card → left side.
const PANEL = {
  login: "polygon(56% 0%, 100% 0%, 100% 100%, 44% 100%)",
  full: "polygon(0% 0%, 100% 0%, 100% 100%, 0% 100%)",
  register: "polygon(0% 0%, 44% 0%, 56% 100%, 0% 100%)",
};

function Panel({ initial, panelRef }: { initial: Mode; panelRef: React.RefObject<HTMLDivElement | null> }) {
  return (
    // The drop-shadow sits on a wrapper so the clipped edge itself glows
    <div className="pointer-events-none absolute inset-0 hidden [filter:drop-shadow(0_0_14px_rgb(217_154_43/0.55))] md:block" aria-hidden>
      <div ref={panelRef} className="absolute inset-0 overflow-hidden bg-maroon-dark" style={{ clipPath: PANEL[initial] }}>
        <PatolaArt seed="auth-panel" className="absolute inset-0 h-full w-full opacity-35" />
        <div className="absolute inset-0 bg-[linear-gradient(135deg,rgb(58_9_17/0.95)_10%,rgb(100_18_32/0.75)_55%,rgb(217_154_43/0.35)_100%)]" />
      </div>
    </div>
  );
}

function Welcome({ title, accent, body, refEl, hidden }: { title: string; accent: string; body: string; refEl: React.RefObject<HTMLDivElement | null>; hidden: boolean }) {
  return (
    <div
      ref={refEl}
      className="relative z-10 hidden flex-col justify-center gap-5 p-12 text-ivory md:flex"
      style={hidden ? { opacity: 0, visibility: "hidden" } : undefined}
      aria-hidden
    >
      <p className="eyebrow text-marigold" data-w>GUJ Patolas</p>
      <p className="font-display text-[clamp(2.6rem,4vw,3.75rem)] leading-[0.95]" data-w>
        {title} <span className="italic text-marigold">{accent}</span>
      </p>
      <p className="max-w-xs text-sm leading-relaxed text-ivory/75" data-w>{body}</p>
    </div>
  );
}

export function AuthSwitcher({ initial, next }: { initial: Mode; next?: string }) {
  const { t } = usePrefs();
  const [mode, setMode] = useState<Mode>(initial);
  const [login, loginFormAction, loginPending] = useActionState<FormState, FormData>(loginAction, undefined);
  const [reg, regFormAction, regPending] = useActionState<FormState, FormData>(registerAction, undefined);
  const busy = useRef(false);

  const panel = useRef<HTMLDivElement>(null);
  const loginForm = useRef<HTMLDivElement>(null);
  const regForm = useRef<HTMLDivElement>(null);
  const loginHello = useRef<HTMLDivElement>(null);
  const regHello = useRef<HTMLDivElement>(null);

  const qs = next ? `?next=${encodeURIComponent(next)}` : "";

  const switchTo = (to: Mode) => {
    if (to === mode || busy.current) return;
    busy.current = true;
    // Keep the address bar in step without leaving the page
    history.replaceState(null, "", `/account/${to}${qs}`);
    document.title = `${to === "register" ? t("account.createAccount") : t("account.signIn")} | GUJ Patolas`;

    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const outForm = to === "register" ? loginForm.current : regForm.current;
    const inForm = to === "register" ? regForm.current : loginForm.current;
    const outHello = to === "register" ? loginHello.current : regHello.current;
    const inHello = to === "register" ? regHello.current : loginHello.current;
    const dir = to === "register" ? 1 : -1; // which way things travel
    const fields = (el: HTMLElement | null) => el?.querySelectorAll("[data-f]") ?? [];
    const words = (el: HTMLElement | null) => el?.querySelectorAll("[data-w]") ?? [];

    const tl = gsap.timeline({
      defaults: { ease: "expo.out" },
      onComplete: () => {
        busy.current = false;
        inForm?.querySelector<HTMLInputElement>("input:not([type=hidden])")?.focus({ preventScroll: true });
      },
    });
    if (reduced) tl.timeScale(20);

    tl.to(fields(outForm), { x: -50 * dir, autoAlpha: 0, duration: 0.45, stagger: 0.04, ease: "power3.in" }, 0)
      .to(words(outHello), { x: 50 * dir, autoAlpha: 0, duration: 0.4, stagger: 0.04, ease: "power3.in" }, 0)
      .to(panel.current, { clipPath: PANEL.full, duration: 0.55, ease: "expo.in" }, 0.05)
      .add(() => setMode(to))
      .set(outForm, { autoAlpha: 0 })
      .set(outHello, { autoAlpha: 0 })
      .set([inForm, inHello], { autoAlpha: 1 })
      .to(panel.current, { clipPath: PANEL[to], duration: 0.9, ease: "expo.out" })
      .fromTo(fields(inForm), { x: 50 * dir, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.8, stagger: 0.06 }, "<0.1")
      .fromTo(words(inHello), { x: -50 * dir, autoAlpha: 0 }, { x: 0, autoAlpha: 1, duration: 0.8, stagger: 0.06 }, "<0.05");
  };

  // Back/forward buttons: follow the URL
  useEffect(() => {
    const onPop = () => switchTo(location.pathname.endsWith("/register") ? "register" : "login");
    addEventListener("popstate", onPop);
    return () => removeEventListener("popstate", onPop);
  });

  const formCol = "relative z-10 col-start-1 row-start-1 flex flex-col justify-center gap-6 p-8 sm:p-12";
  const hide = { opacity: 0, visibility: "hidden" as const };
  const switchLink = "font-medium text-maroon link-line [background-size:100%_1px] hover:[background-size:0_1px]";

  return (
    <div className="mx-auto max-w-[1100px] px-5 pb-16 pt-10 md:px-10">
      <div className="glow-card grid overflow-hidden md:min-h-[600px] md:grid-cols-2">
        <Panel initial={initial} panelRef={panel} />

        {/* Sign in — left half */}
        <div ref={loginForm} className={`${formCol} md:col-start-1`} style={initial === "login" ? undefined : hide} inert={mode !== "login"}>
          <div data-f>
            <p className="eyebrow mb-3">{t("account.members")}</p>
            <h1 className="text-5xl">{t("account.login.h1a")} <span className="italic text-maroon">{t("account.login.h1b")}</span></h1>
          </div>
          <form action={loginFormAction} className="space-y-6">
            <input type="hidden" name="next" value={next ?? ""} />
            <div data-f><Field id="login-email" name="email" type="email" label={t("account.email")} icon="mail" required autoComplete="email" /></div>
            <div data-f><PasswordField id="login-password" label={t("account.password")} required autoComplete="current-password" /></div>
            {login?.error && <p className="alert-error" role="alert">{login.error}</p>}
            <div data-f className="pt-2">
              <button className="btn btn-primary w-full" disabled={loginPending}>
                {loginPending ? t("account.signingIn") : t("account.signIn")}
              </button>
            </div>
          </form>
          <p className="text-center text-sm text-muted" data-f>
            {t("account.newHere")}{" "}
            <Link href={`/account/register${qs}`} className={switchLink} onClick={(e) => { e.preventDefault(); switchTo("register"); }}>
              {t("account.createLink")}
            </Link>
          </p>
        </div>

        <div className="col-start-2 row-start-1 hidden md:flex">
          <Welcome
            refEl={loginHello}
            hidden={initial !== "login"}
            title={t("account.login.helloTitle")}
            accent={t("account.login.helloAccent")}
            body={t("account.login.helloBody")}
          />
        </div>

        {/* Create account — right half */}
        <div ref={regForm} className={`${formCol} md:col-start-2`} style={initial === "register" ? undefined : hide} inert={mode !== "register"}>
          <div data-f>
            <p className="eyebrow mb-3">{t("account.reg.eyebrow")}</p>
            <h1 className="text-5xl">{t("account.reg.h1a")} <span className="italic text-maroon">{t("account.reg.h1b")}</span></h1>
          </div>
          <form action={regFormAction} className="space-y-6">
            <input type="hidden" name="next" value={next ?? ""} />
            <div data-f><Field id="reg-name" name="name" label={t("account.fullName")} icon="user" required autoComplete="name" /></div>
            <div data-f><Field id="reg-email" name="email" type="email" label={t("account.email")} icon="mail" required autoComplete="email" /></div>
            <div data-f>
              <PasswordField id="reg-password" label={t("account.password")} required minLength={10} autoComplete="new-password" hint={t("account.pwHint")} />
            </div>
            {reg?.error && <p className="alert-error" role="alert">{reg.error}</p>}
            <div data-f className="pt-2">
              <button className="btn btn-primary w-full" disabled={regPending}>
                {regPending ? t("account.creating") : t("account.createAccount")}
              </button>
            </div>
          </form>
          <p className="text-center text-sm text-muted" data-f>
            {t("account.alreadyMember")}{" "}
            <Link href={`/account/login${qs}`} className={switchLink} onClick={(e) => { e.preventDefault(); switchTo("login"); }}>
              {t("account.signIn")}
            </Link>
          </p>
        </div>

        <div className="col-start-1 row-start-1 hidden md:flex">
          <Welcome
            refEl={regHello}
            hidden={initial !== "register"}
            title={t("account.reg.helloTitle")}
            accent={t("account.reg.helloAccent")}
            body={t("account.reg.helloBody")}
          />
        </div>
      </div>
    </div>
  );
}

export function LoginForm({ next }: { next?: string }) {
  return <AuthSwitcher initial="login" next={next} />;
}

export function RegisterForm({ next }: { next?: string }) {
  return <AuthSwitcher initial="register" next={next} />;
}

export function Verify2faForm() {
  const { t } = usePrefs();
  const [state, action, pending] = useActionState<FormState, FormData>(verify2faAction, undefined);
  return (
    <div className="mx-auto max-w-[1100px] px-5 pb-16 pt-10 md:px-10">
      <div className="glow-card relative grid overflow-hidden md:min-h-[520px] md:grid-cols-2">
        <Panel initial="register" panelRef={{ current: null }} />
        <div className="relative z-10 hidden md:flex">
          <div className="flex flex-col justify-center gap-5 p-12 text-ivory">
            <p className="eyebrow text-marigold">{t("account.v.eyebrow")}</p>
            <p className="font-display text-[clamp(2.6rem,4vw,3.75rem)] leading-[0.95]">
              {t("account.v.titleA")} <span className="italic text-marigold">{t("account.v.titleB")}</span>
            </p>
            <p className="max-w-xs text-sm leading-relaxed text-ivory/75">{t("account.v.body")}</p>
          </div>
        </div>
        <div className="relative z-10 flex flex-col justify-center gap-6 p-8 sm:p-12">
          <div>
            <h1 className="text-5xl">{t("account.v.h1a")} <span className="italic text-maroon">{t("account.v.h1b")}</span></h1>
            <p className="mt-3 text-sm text-muted">{t("account.v.sub")}</p>
          </div>
          <form action={action} className="space-y-6">
            <Field
              id="code"
              name="code"
              label={t("account.v.label")}
              icon="key"
              required
              autoFocus
              autoComplete="one-time-code"
              maxLength={10}
              className="[&_input]:font-mono [&_input]:text-2xl [&_input]:tracking-[0.4em]"
              hint={t("account.v.hint")}
            />
            {state?.error && <p className="alert-error" role="alert">{state.error}</p>}
            <button className="btn btn-primary w-full" disabled={pending}>{pending ? t("account.v.verifying") : t("account.v.verify")}</button>
          </form>
        </div>
      </div>
    </div>
  );
}
