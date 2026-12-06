import { Link } from "@tanstack/react-router";
import { type FormEvent, useState } from "react";
import { adminApiClient } from "../../lib/api";

export function Login({ agent, onLogin }: { agent: boolean; onLogin: (token: string) => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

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
    <main className="grid min-h-screen place-items-center px-5 py-10">
      <section className="motion-enter w-full max-w-sm rounded-2xl border border-stone-200 bg-white p-7">
        <img
          src="/brand/king-cigar-emblem.svg"
          alt="KingCigar"
          className="mb-5 h-12 w-auto rounded bg-[#0f2140] p-2"
        />
        <h1 className="mb-6 text-2xl font-semibold tracking-tight">
          {agent ? "代理登录" : "管理员登录"}
        </h1>
        <form onSubmit={submit} className="space-y-4">
          <label className="block text-sm font-medium">
            邮箱
            <input
              name="email"
              type="email"
              autoComplete="email"
              required
              className="ops-input mt-1 w-full"
            />
          </label>
          <label className="block text-sm font-medium">
            密码
            <input
              name="password"
              type="password"
              autoComplete="current-password"
              required
              className="ops-input mt-1 w-full"
            />
          </label>
          {error && (
            <p role="alert" className="text-sm text-red-700">
              {error}
            </p>
          )}
          <button type="submit" className="ops-button w-full" disabled={busy}>
            {busy ? "登录中…" : "登录"}
          </button>
        </form>
        <Link
          to={agent ? "/" : "/partner"}
          className="mt-5 inline-block text-sm underline underline-offset-4"
        >
          {agent ? "管理员入口" : "代理入口"}
        </Link>
      </section>
    </main>
  );
}
