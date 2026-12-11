import { Button } from "@repo/ui";
import { Link } from "@tanstack/react-router";
import { ArrowRight, Eye, EyeOff, Lock } from "lucide-react";
import { type FormEvent, useState } from "react";
import { adminApiClient } from "../../lib/api";

export function Login({ agent, onLogin }: { agent: boolean; onLogin: (token: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const body = {
      email: String(form.get("email") ?? "").trim(),
      password: String(form.get("password") ?? ""),
    };
    setBusy(true);
    setError("");
    try {
      const result = agent
        ? await adminApiClient.POST("/v1/auth/agent/login", { body })
        : await adminApiClient.POST("/v1/auth/admin/login", { body });
      if (!result.data) throw new Error(result.error?.detail ?? "登录失败，请检查邮箱和密码。");
      onLogin(result.data.token);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "登录失败，请重试。");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="grid min-h-screen place-items-center bg-[#f6f4ef] px-5 py-10">
      <section className="motion-enter w-full max-w-md overflow-hidden rounded-2xl border border-[#e2ddd2] bg-white shadow-[0_18px_48px_rgba(15,33,64,0.12)]">
        <div className="bg-[#0f2140] px-7 py-6 text-white">
          <img
            src="/brand/cigar-wharf-logo.png"
            alt="CIGAR WHARF · 雪茄码头"
            className="h-12 w-auto"
          />
          <p className="mt-3 text-xs font-semibold uppercase tracking-[0.18em] text-[#dcba83]">
            {agent ? "PARTNER WORKSPACE" : "OPERATIONS CONSOLE"}
          </p>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight text-white">
            {agent ? "代理工作台登录" : "管理后台登录"}
          </h1>
        </div>

        <div className="p-7">
          <form onSubmit={submit} className="space-y-4">
            <label className="block text-sm font-medium text-[#0f2140]">
              邮箱地址
              <input
                name="email"
                type="email"
                autoComplete="email"
                placeholder="operator@cigarwharf.example"
                required
                className="ops-input mt-1.5 w-full"
              />
            </label>
            <label className="block text-sm font-medium text-[#0f2140]">
              登录密码
              <div className="relative mt-1.5">
                <input
                  name="password"
                  type={showPassword ? "text" : "password"}
                  autoComplete="current-password"
                  required
                  className="ops-input w-full pr-11"
                />
                <button
                  type="button"
                  aria-label={showPassword ? "隐藏密码" : "显示密码"}
                  onClick={() => setShowPassword((prev) => !prev)}
                  className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-md text-slate-500 transition hover:bg-stone-100 hover:text-[#0f2140]"
                >
                  {showPassword ? (
                    <EyeOff className="h-4 w-4" aria-hidden="true" />
                  ) : (
                    <Eye className="h-4 w-4" aria-hidden="true" />
                  )}
                </button>
              </div>
            </label>
            {error && (
              <p
                role="alert"
                className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800"
              >
                {error}
              </p>
            )}
            <Button type="submit" size="lg" className="w-full" disabled={busy}>
              <Lock className="h-4 w-4" aria-hidden="true" />
              <span>{busy ? "正在验证身份…" : "安全登录"}</span>
            </Button>
          </form>

          <div className="mt-6 border-t border-[#ece8df] pt-4">
            <Link
              to={agent ? "/" : "/partner"}
              className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1e3872] hover:text-[#7c6131]"
            >
              <span>{agent ? "切换到管理员后台入口" : "前往代理分销工作台"}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </section>
    </main>
  );
}
