import { AlertCircle, Eye, EyeOff, Loader2, LogIn, UserPlus } from "lucide-react";
import { useId, useState, type CSSProperties, type FormEvent } from "react";
import { apps, hub } from "../apps.config";
import { useAuth } from "../lib/auth";

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** 0 to 4: length, longer length, mixed case, and digits or symbols. */
function passwordScore(password: string): number {
  let score = 0;
  if (password.length >= 8) score++;
  if (password.length >= 12) score++;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score++;
  if (/\d/.test(password) && /[^A-Za-z0-9]/.test(password)) score++;
  return score;
}

const STRENGTH = [
  { label: "Too short", bar: "bg-down", text: "text-down" },
  { label: "Weak", bar: "bg-down", text: "text-down" },
  { label: "Fair", bar: "bg-[#f5b544]", text: "text-[#f5b544]" },
  { label: "Good", bar: "bg-live", text: "text-live" },
  { label: "Strong", bar: "bg-live", text: "text-live" },
];

const inputClass =
  "w-full rounded-lg border border-line-strong bg-white/[0.04] px-3.5 py-2.5 text-sm text-fg " +
  "placeholder:text-muted/60 transition-colors outline-none hover:border-white/25 " +
  "focus:border-fg/70 focus:bg-white/[0.06] aria-[invalid=true]:border-down/70";

function BrandPanel() {
  return (
    <aside className="auth-panel relative hidden overflow-hidden border-r border-line lg:flex lg:flex-col lg:justify-between lg:p-12">
      <div className="auth-aurora" aria-hidden />
      <p className="relative text-sm font-medium tracking-tight">{hub.name}</p>

      <div className="relative">
        <h2 className="auth-rise text-[2.75rem] font-medium leading-[1.05] tracking-[-0.035em]">
          Everything you track,
          <br />
          <span className="text-muted">one sign-in.</span>
        </h2>
        <ul className="mt-10 space-y-3">
          {apps.map((app, index) => {
            const Icon = app.icon;
            return (
              <li
                key={app.id}
                className="auth-rise flex items-center gap-4 rounded-xl border border-line bg-white/[0.03] p-4 backdrop-blur"
                style={{ "--accent": app.accent, animationDelay: `${120 + index * 90}ms` } as CSSProperties}
              >
                <span className="icon-tile grid size-10 shrink-0 place-items-center rounded-lg">
                  <Icon size={19} strokeWidth={1.75} />
                </span>
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{app.name}</span>
                  <span className="block truncate text-[0.8125rem] text-muted">{app.tagline}</span>
                </span>
              </li>
            );
          })}
        </ul>
      </div>

      <p className="relative text-xs text-muted">Each account keeps its own data, private to you.</p>
    </aside>
  );
}

export default function AuthScreen() {
  const { signIn, signUp } = useAuth();
  const ids = { name: useId(), email: useId(), password: useId(), error: useId() };
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [capsLock, setCapsLock] = useState(false);
  const [emailTouched, setEmailTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const signup = mode === "signup";
  const emailInvalid = emailTouched && email !== "" && !EMAIL_RE.test(email.trim());
  const score = passwordScore(password);
  const strength = STRENGTH[score];

  const switchMode = (next: "login" | "signup") => {
    setMode(next);
    setError(null);
  };

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (busy) return;
    setError(null);
    if (!EMAIL_RE.test(email.trim())) {
      setEmailTouched(true);
      return;
    }
    if (signup && password.length < 8) {
      setError("Use at least 8 characters for your password.");
      return;
    }
    setBusy(true);
    try {
      if (signup) await signUp(name, email, password);
      else await signIn(email, password);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Try again.");
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-dvh bg-ink lg:grid-cols-[1.05fr_1fr]">
      <BrandPanel />

      <main className="relative grid place-items-center px-5 py-10 sm:px-10">
        <div className="auth-glow-mobile lg:hidden" aria-hidden />
        <div className="auth-rise relative w-full max-w-[22.5rem]">
          <p className="mb-10 text-sm font-medium tracking-tight lg:hidden">{hub.name}</p>

          <h1 className="text-[1.75rem] font-semibold tracking-tight">
            {signup ? "Create your account" : "Welcome back"}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">
            {signup
              ? "One account opens all your apps, with your own private data."
              : "Sign in to open your apps."}
          </p>

          <div
            role="tablist"
            aria-label="Sign in or create an account"
            className="mt-7 grid grid-cols-2 rounded-lg border border-line bg-white/[0.03] p-1 text-sm"
          >
            {(["login", "signup"] as const).map((value) => (
              <button
                key={value}
                type="button"
                role="tab"
                aria-selected={mode === value}
                onClick={() => switchMode(value)}
                className={`cursor-pointer rounded-md px-3 py-1.5 font-medium transition-colors ${
                  mode === value ? "bg-white/10 text-fg" : "text-muted hover:text-fg"
                }`}
              >
                {value === "login" ? "Sign in" : "Create account"}
              </button>
            ))}
          </div>

          <form onSubmit={submit} noValidate className="mt-6 space-y-4">
            {signup && (
              <div>
                <label htmlFor={ids.name} className="label">
                  Name
                </label>
                <input
                  id={ids.name}
                  className={`${inputClass} mt-2`}
                  placeholder="What should we call you?"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  autoComplete="name"
                  maxLength={60}
                />
              </div>
            )}

            <div>
              <label htmlFor={ids.email} className="label">
                Email
              </label>
              <input
                id={ids.email}
                className={`${inputClass} mt-2`}
                type="email"
                inputMode="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onBlur={() => setEmailTouched(true)}
                autoComplete="email"
                autoFocus
                aria-invalid={emailInvalid}
                aria-describedby={emailInvalid ? `${ids.email}-error` : undefined}
              />
              {emailInvalid && (
                <p id={`${ids.email}-error`} className="mt-1.5 text-xs text-down">
                  Enter a valid email address.
                </p>
              )}
            </div>

            <div>
              <label htmlFor={ids.password} className="label">
                Password
              </label>
              <div className="relative mt-2">
                <input
                  id={ids.password}
                  className={`${inputClass} pr-11`}
                  type={showPassword ? "text" : "password"}
                  placeholder={signup ? "At least 8 characters" : "Your password"}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  onKeyUp={(e) => setCapsLock(e.getModifierState("CapsLock"))}
                  onBlur={() => setCapsLock(false)}
                  autoComplete={signup ? "new-password" : "current-password"}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((shown) => !shown)}
                  aria-label={showPassword ? "Hide password" : "Show password"}
                  aria-pressed={showPassword}
                  className="absolute inset-y-0 right-0 grid w-11 cursor-pointer place-items-center text-muted transition-colors hover:text-fg"
                >
                  {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                </button>
              </div>

              {capsLock && <p className="mt-1.5 text-xs text-[#f5b544]">Caps Lock is on.</p>}

              {signup && password !== "" && (
                <div className="mt-2.5" aria-live="polite">
                  <div className="flex gap-1.5" aria-hidden>
                    {[1, 2, 3, 4].map((step) => (
                      <span
                        key={step}
                        className={`h-1 flex-1 rounded-full transition-colors duration-300 ${
                          score >= step ? strength.bar : "bg-white/10"
                        }`}
                      />
                    ))}
                  </div>
                  <p className={`mt-1.5 text-xs ${strength.text}`}>{strength.label}</p>
                </div>
              )}
            </div>

            {error && (
              <p
                id={ids.error}
                role="alert"
                className="flex items-start gap-2 rounded-lg border border-down/30 bg-down/10 px-3 py-2.5 text-sm text-down"
              >
                <AlertCircle size={16} className="mt-0.5 shrink-0" />
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={busy}
              className="inline-flex w-full cursor-pointer items-center justify-center gap-2 rounded-lg bg-fg px-4 py-2.5 text-sm font-semibold text-ink transition-opacity hover:opacity-90 disabled:cursor-default disabled:opacity-60"
            >
              {busy ? (
                <Loader2 size={16} className="motion-safe:animate-spin" />
              ) : signup ? (
                <UserPlus size={16} />
              ) : (
                <LogIn size={16} />
              )}
              {busy ? (signup ? "Creating account…" : "Signing in…") : signup ? "Create account" : "Sign in"}
            </button>
          </form>
        </div>
      </main>
    </div>
  );
}
