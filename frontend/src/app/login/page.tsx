"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/lib/auth";
import { api } from "@/lib/api";
import { ProductTour } from "@/components/ProductTour";
import { PublicBrand } from "@/components/PublicFormLayout";
import { Button, ErrorBanner, Field, Input } from "@/components/ui";
import { ArrowUpRightIcon } from "@/components/icons";

const BRANDING_DEFAULTS = { appName: "Thanjai Property", logoUrl: null as string | null };

const DEMO_ACCOUNTS = [
  ["Super Admin", "admin@realrest.example"],
  ["Sales Manager", "manager@realrest.example"],
  ["Sales Executive", "kavitha@realrest.example"],
  ["Sales Executive", "arun@realrest.example"],
  ["Property Staff", "priya@realrest.example"],
  ["Partner User", "senthil@chennaiprime.example"],
] as const;

export default function LoginPage() {
  const { login } = useAuth();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [forgotMode, setForgotMode] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [branding, setBranding] = useState(BRANDING_DEFAULTS);

  useEffect(() => {
    api
      .get<{ data: Partial<typeof BRANDING_DEFAULTS> }>("/settings/branding/public")
      .then((r) => setBranding({ ...BRANDING_DEFAULTS, ...r.data }))
      .catch(() => {});
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      if (forgotMode) {
        const res = await api.post<{ message: string }>("/auth/forgot-password", { email });
        setInfo(res.message);
      } else {
        await login(email, password);
        router.push("/dashboard");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong");
    } finally {
      setBusy(false);
    }
  }

  function changeMode(restorePassword: boolean) {
    setForgotMode(restorePassword);
    setShowPassword(false);
    setError(null);
    setInfo(null);
  }

  return (
    <main className="public-surface grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
      <div className="flex min-w-0 flex-col px-5 py-6 sm:px-10 lg:px-12 lg:py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <PublicBrand branding={branding} />
          <ProductTour />
        </div>
        <section aria-labelledby="login-heading" className="mx-auto flex w-full max-w-[420px] flex-1 flex-col justify-center py-8 sm:py-12">
          <div className="rounded-[1.5rem] border border-slate-200/80 bg-white p-5 shadow-card sm:p-8">
            <header className="mb-6">
              <h1 id="login-heading" className="text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">{forgotMode ? "Reset your password" : "Sign in"}</h1>
              <p className="mt-2 text-sm leading-relaxed text-slate-600">{forgotMode ? "Enter your email to receive a reset link." : "Enter your credentials to access your CRM workspace."}</p>
            </header>
            <ErrorBanner message={error} />
            {info && <div role="status" className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800">{info}</div>}
            <form onSubmit={handleSubmit} className="space-y-4">
              <Field label="Email address">
                <Input type="email" autoComplete="username" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@company.com" className="min-h-11" />
              </Field>
              {!forgotMode && (
                <div>
                  <label htmlFor="login-password" className="mb-1.5 block text-xs font-semibold text-slate-700">Password</label>
                  <div className="relative">
                    <Input id="login-password" type={showPassword ? "text" : "password"} autoComplete="current-password" required value={password} onChange={(e) => setPassword(e.target.value)} className="min-h-11 !pr-16" />
                    <button type="button" onClick={() => setShowPassword((visible) => !visible)} className="absolute inset-y-0 right-2 my-1 rounded-lg px-2 text-xs font-semibold text-indigo-700 hover:bg-indigo-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-700" aria-label={showPassword ? "Hide password" : "Show password"}>
                      {showPassword ? "Hide" : "Show"}
                    </button>
                  </div>
                  <div className="mt-2 flex justify-end">
                    <button type="button" disabled={busy} className="rounded text-xs font-semibold text-indigo-700 hover:underline disabled:opacity-60" onClick={() => changeMode(true)}>Forgot password?</button>
                  </div>
                </div>
              )}
              <Button type="submit" disabled={busy} className="!min-h-11 w-full">
                {busy ? "Please wait…" : forgotMode ? "Send reset link" : "Sign in"}
                {!busy && <ArrowUpRightIcon className="h-4 w-4" />}
              </Button>
            </form>
            {forgotMode ? (
              <button type="button" disabled={busy} className="mt-4 text-sm font-semibold text-indigo-700 hover:underline disabled:opacity-60" onClick={() => changeMode(false)}>Back to sign in</button>
            ) : (
              <details className="group mt-5 border-t border-slate-100 pt-4">
                <summary className="cursor-pointer list-none rounded-lg text-sm font-semibold text-slate-700 hover:text-indigo-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-indigo-700 [&::-webkit-details-marker]:hidden">
                  <span className="flex items-center justify-between gap-2">
                    <span>Demo accounts</span>
                    <span aria-hidden="true" className="rounded-md bg-indigo-50 px-2 py-0.5 text-indigo-700">
                      <span className="group-open:hidden">+</span>
                      <span className="hidden group-open:inline">−</span>
                    </span>
                  </span>
                </summary>
                <div className="mt-3 grid gap-1.5 sm:grid-cols-2">
                  {DEMO_ACCOUNTS.map(([role, demoEmail]) => (
                    <button
                      key={demoEmail}
                      type="button"
                      disabled={busy}
                      className="min-w-0 rounded-lg border border-slate-100 bg-slate-50 px-2.5 py-2 text-left hover:border-indigo-200 hover:bg-indigo-50 disabled:opacity-60"
                      onClick={() => { setEmail(demoEmail); setPassword("Admin@1234"); changeMode(false); }}
                    >
                      <span className="block text-xs font-semibold text-slate-700">{role}</span>
                      <span className="block break-all text-[11px] text-slate-600">{demoEmail}</span>
                    </button>
                  ))}
                </div>
              </details>
            )}
          </div>
        </section>
      </div>
      <div aria-hidden="true" className="login-architecture hidden min-h-[calc(100dvh-2rem)] rounded-[1.75rem] bg-indigo-950 lg:m-4 lg:block" />
    </main>
  );
}
