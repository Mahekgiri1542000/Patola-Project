"use client";

import { useState } from "react";
import { usePrefs } from "@/components/prefs/PrefsProvider";

const ICONS = {
  user: <><circle cx="12" cy="8" r="4" /><path d="M4 21c0-4.4 3.6-7 8-7s8 2.6 8 7" /></>,
  mail: <><rect x="3" y="5" width="18" height="14" rx="1" /><path d="m3 6 9 7 9-7" /></>,
  phone: <><rect x="6" y="2" width="12" height="20" rx="2" /><path d="M11 18h2" /></>,
  lock: <><rect x="4" y="10" width="16" height="11" rx="1" /><path d="M8 10V7a4 4 0 0 1 8 0v3" /></>,
  home: <><path d="M3 11 12 4l9 7" /><path d="M5 10v10h14V10" /></>,
  pin: <><path d="M12 21s-7-6.2-7-11a7 7 0 0 1 14 0c0 4.8-7 11-7 11Z" /><circle cx="12" cy="10" r="2.5" /></>,
  city: <><path d="M3 21h18" /><path d="M5 21V8l6-4v17" /><path d="M11 21V10h8v11" /></>,
  note: <><path d="M5 3h10l4 4v14H5z" /><path d="M9 12h6M9 16h4" /></>,
  key: <><circle cx="8" cy="15" r="4" /><path d="m11 12 9-9M17 6l3 3" /></>,
  chevron: <path d="m6 9 6 6 6-6" />,
  eye: <><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12Z" /><circle cx="12" cy="12" r="3" /></>,
  eyeOff: <><path d="M3 3l18 18" /><path d="M10.6 5.1A10 10 0 0 1 12 5c6.5 0 10 7 10 7a17 17 0 0 1-3.2 4.1M6.6 6.6C3.8 8.4 2 12 2 12s3.5 7 10 7a9.8 9.8 0 0 0 4.4-1" /><path d="M9.9 9.9a3 3 0 0 0 4.2 4.2" /></>,
} as const;

export type IconName = keyof typeof ICONS;

export function Icon({ name, className = "" }: { name: IconName; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" className={className} aria-hidden>
      {ICONS[name]}
    </svg>
  );
}

type InputProps = React.InputHTMLAttributes<HTMLInputElement> & {
  id: string;
  label: string;
  icon?: IconName;
  hint?: string;
  dark?: boolean;
  className?: string;
};

/** Underlined input whose label floats up on focus. */
export function Field({ id, label, icon, hint, dark, className = "", ...input }: InputProps) {
  return (
    <div className={className}>
      <div className={`field ${dark ? "field-dark" : ""}`}>
        <input id={id} name={input.name ?? id} {...input} placeholder=" " />
        <label htmlFor={id}>{label}</label>
        {icon && <Icon name={icon} className="field-icon" />}
        <span className="field-line" aria-hidden />
      </div>
      {hint && <p className="field-hint">{hint}</p>}
    </div>
  );
}

/** Password field with an eye button to show or hide what was typed. */
export function PasswordField({ id, label, hint, dark, className = "", ...input }: Omit<InputProps, "icon" | "type">) {
  const [show, setShow] = useState(false);
  const { t } = usePrefs();
  return (
    <div className={className}>
      <div className={`field ${dark ? "field-dark" : ""}`}>
        <input id={id} name={input.name ?? "password"} {...input} type={show ? "text" : "password"} placeholder=" " />
        <label htmlFor={id}>{label}</label>
        <button
          type="button"
          className="field-icon"
          onClick={() => setShow((s) => !s)}
          aria-label={show ? t("account.hidePw") : t("account.showPw")}
          aria-controls={id}
          aria-pressed={show}
        >
          <Icon name={show ? "eyeOff" : "eye"} className="h-full w-full" />
        </button>
        <span className="field-line" aria-hidden />
      </div>
      {hint && <p className="field-hint">{hint}</p>}
    </div>
  );
}

type AreaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement> & { id: string; label: string; icon?: IconName; className?: string };

export function TextAreaField({ id, label, icon, className = "", ...area }: AreaProps) {
  return (
    <div className={`field ${className}`}>
      <textarea id={id} name={area.name ?? id} {...area} placeholder=" " />
      <label htmlFor={id}>{label}</label>
      {icon && <Icon name={icon} className="field-icon" />}
      <span className="field-line" aria-hidden />
    </div>
  );
}

type SelectProps = React.SelectHTMLAttributes<HTMLSelectElement> & { id: string; label: string; options: (string | { value: string; label: string })[]; className?: string };

export function SelectField({ id, label, options, className = "", ...select }: SelectProps) {
  return (
    <div className={`field ${className}`}>
      <select id={id} name={select.name ?? id} {...select}>
        {options.map((o) => (typeof o === "string" ? <option key={o}>{o}</option> : <option key={o.value} value={o.value}>{o.label}</option>))}
      </select>
      <label htmlFor={id}>{label}</label>
      <Icon name="chevron" className="field-icon pointer-events-none" />
      <span className="field-line" aria-hidden />
    </div>
  );
}
