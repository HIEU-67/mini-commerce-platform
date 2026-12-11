"use client";

import { useState, type FormEvent } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { AlertTriangle, Loader2, LogIn, ShieldAlert, Sparkles } from "lucide-react";
import { parseApiError, type PublicUserDto } from "@/lib/types/commerce";

const SEEDED_DEMO_ACCOUNTS = [
  {
    label: "Tài khoản ADMIN",
    role: "ADMIN" as const,
    email: "admin@minicommerce.local",
    password: "Admin@123456",
  },
  {
    label: "Tài khoản CUSTOMER",
    role: "CUSTOMER" as const,
    email: "customer@minicommerce.local",
    password: "Customer@123456",
  },
];

function getSafeNextPath(rawNext: string | null): string | null {
  if (!rawNext) return null;
  if (!rawNext.startsWith("/") || rawNext.startsWith("//")) {
    return null;
  }
  return rawNext;
}

export function LoginForm() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const nextPath = getSafeNextPath(searchParams.get("next"));
  const reason = searchParams.get("reason");

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (submitting) return;

    setSubmitting(true);
    setErrorMsg(null);

    try {
      const response = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, password }),
      });

      if (!response.ok) {
        const parsed = await parseApiError(response, "Đăng nhập thất bại.");
        setErrorMsg(`[${parsed.code}] ${parsed.message}`);
        return;
      }

      const data = (await response.json()) as { user: PublicUserDto };
      window.dispatchEvent(new Event("auth:changed"));

      const target =
        nextPath && (data.user.role === "ADMIN" || !nextPath.startsWith("/admin"))
          ? nextPath
          : data.user.role === "ADMIN"
            ? "/admin"
            : "/";

      router.push(target);
      router.refresh();
    } catch {
      setErrorMsg("Lỗi kết nối tới máy chủ khi đăng nhập.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="mx-auto max-w-md space-y-6">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
        <div className="border-b border-slate-100 pb-4">
          <h1 className="text-xl font-bold text-slate-900">Đăng nhập</h1>
          <p className="mt-1 text-sm text-slate-500">
            Đăng nhập bằng tài khoản CUSTOMER hoặc ADMIN (HttpOnly session cookie).
          </p>
        </div>

        {reason === "auth_required" && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-900">
            <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Vui lòng đăng nhập bằng tài khoản <strong>ADMIN</strong> để truy cập trang Quản trị.
            </span>
          </div>
        )}

        {errorMsg && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-sm text-rose-800">
            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="mt-5 space-y-4">
          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@example.com"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <div>
            <label className="mb-1.5 block text-sm font-medium text-slate-700">
              Mật khẩu
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900 focus:border-slate-900 focus:outline-none"
            />
          </div>

          <button
            type="submit"
            disabled={submitting}
            className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-slate-900 px-4 py-2.5 text-sm font-semibold text-white hover:bg-slate-800 disabled:bg-slate-400"
          >
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <LogIn className="h-4 w-4" />
            )}
            Đăng nhập
          </button>
        </form>

        <p className="mt-4 text-center text-xs text-slate-600">
          Chưa có tài khoản?{" "}
          <Link href="/register" className="font-semibold text-slate-900 underline">
            Đăng ký ngay
          </Link>
        </p>
      </div>

      <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
        <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-700">
          <Sparkles className="h-3.5 w-3.5 text-indigo-600" />
          Tài khoản mẫu Seed (Local Dev)
        </div>
        <div className="mt-3 space-y-2">
          {SEEDED_DEMO_ACCOUNTS.map((acc) => (
            <div
              key={acc.email}
              className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-slate-100 bg-slate-50 px-3 py-2 text-xs"
            >
              <div>
                <p className="font-semibold text-slate-900">{acc.label}</p>
                <p className="font-mono text-[11px] text-slate-600">
                  {acc.email} / {acc.password}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setEmail(acc.email);
                  setPassword(acc.password);
                  setErrorMsg(null);
                }}
                className="rounded-md border border-slate-300 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 hover:bg-slate-100"
              >
                Điền nhanh
              </button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
