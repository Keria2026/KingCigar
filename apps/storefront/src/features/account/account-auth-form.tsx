"use client";

import { Button } from "@repo/ui";
import { useMutation } from "@tanstack/react-query";
import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useRef, useState } from "react";
import type { StoreLocale } from "../../i18n/config";
import { getStoreApiClient } from "../../lib/api";
import { readReferral } from "./session";

const inputClass =
  "block h-11 w-full min-w-0 rounded-md border border-[#968a7c] bg-white px-3.5 text-base text-[var(--mc-navy)] placeholder:text-[#746d64] focus:border-[var(--mc-navy)] focus:outline-2 focus:outline-[var(--mc-navy)] focus:outline-offset-2";
const labelClass = "block text-sm font-semibold text-[var(--mc-navy)]";

export function AccountAuthForm({
  locale,
  register,
  onAuthenticated,
}: {
  locale: StoreLocale;
  register: boolean;
  onAuthenticated: (token: string) => void;
}) {
  const zh = locale === "zh";
  const [showPassword, setShowPassword] = useState(false);
  const emailInput = useRef<HTMLInputElement>(null);
  const verificationInput = useRef<HTMLInputElement>(null);
  const client = getStoreApiClient();

  const verification = useMutation({
    mutationFn: async (email: string) => {
      const result = await client.POST("/v1/auth/customer/verification", { body: { email } });
      if (!result.response.ok) {
        throw new Error(
          result.error?.detail ??
            (zh
              ? "验证邮件发送失败，请重试。"
              : "Could not send the verification email. Try again."),
        );
      }
    },
  });

  const session = useMutation({
    mutationFn: async (form: FormData) => {
      const credentials = {
        email: String(form.get("email") ?? "").trim(),
        password: String(form.get("password") ?? ""),
      };
      const result = register
        ? await client.POST("/v1/auth/customer/register", {
            body: {
              ...credentials,
              full_name: String(form.get("name") ?? "").trim(),
              phone: "",
              referral_code: readReferral(),
              verification_token: String(form.get("verification") ?? "").trim(),
            },
          })
        : await client.POST("/v1/auth/customer/login", { body: credentials });
      if (!result.data) {
        const fallback = register
          ? zh
            ? "无法创建账户，请检查填写的信息。"
            : "Could not create your account. Check your details."
          : zh
            ? "无法登录，请检查邮箱和密码。"
            : "Could not sign in. Check your email and password.";
        throw new Error(result.error?.detail ?? fallback);
      }
      return result.data.token;
    },
    onSuccess: onAuthenticated,
  });

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!session.isPending) session.mutate(new FormData(event.currentTarget));
  }

  const title = register ? (zh ? "创建账户" : "Create an account") : zh ? "登录账户" : "Sign in";
  const accountPath = `/${locale}/account`;

  return (
    <section className="bg-[var(--mc-canvas)] px-4 py-8 sm:px-6 sm:py-14">
      <div className="mx-auto w-full max-w-[30rem] rounded-2xl border border-[var(--mc-border)] bg-white px-5 py-7 sm:px-9 sm:py-9">
        <header className="mb-6 text-center sm:mb-7">
          <h1 className="text-3xl leading-tight font-semibold sm:text-4xl">{title}</h1>
          <p className="mt-2 text-sm leading-6 text-[#625a51]">
            {register
              ? zh
                ? "验证邮箱后，即可在账户中查看订单。"
                : "Verify your email to view orders in your account."
              : zh
                ? "登录后查看订单和物流进度。"
                : "Sign in to view orders and track deliveries."}
          </p>
        </header>

        <form onSubmit={submit} className="grid gap-4" aria-busy={session.isPending}>
          {register && (
            <label className={labelClass}>
              {zh ? "姓名" : "Name"}
              <input
                name="name"
                autoComplete="name"
                required
                minLength={2}
                maxLength={120}
                className={`mt-1.5 ${inputClass}`}
              />
            </label>
          )}

          <div
            className={`grid items-end gap-2 ${register ? "min-[440px]:grid-cols-[minmax(0,1fr)_auto]" : ""}`}
          >
            <label className={`min-w-0 ${labelClass}`}>
              {zh ? "邮箱" : "Email"}
              <input
                ref={emailInput}
                type="email"
                name="email"
                autoComplete="email"
                required
                onChange={() => {
                  verification.reset();
                  if (verificationInput.current) verificationInput.current.value = "";
                }}
                className={`mt-1.5 ${inputClass}`}
              />
            </label>
            {register && (
              <Button
                variant="secondary"
                className="h-11 rounded-md px-3.5"
                disabled={verification.isPending || session.isPending}
                onClick={() => {
                  const field = emailInput.current;
                  if (field?.reportValidity()) verification.mutate(field.value.trim());
                }}
              >
                {verification.isPending
                  ? zh
                    ? "发送中…"
                    : "Sending…"
                  : verification.isSuccess
                    ? zh
                      ? "重新发送"
                      : "Resend email"
                    : zh
                      ? "发送验证邮件"
                      : "Send verification email"}
              </Button>
            )}
          </div>

          {register && (
            <div>
              <label className={labelClass} htmlFor="account-verification">
                {zh ? "邮件验证凭证" : "Email verification token"}
              </label>
              <input
                ref={verificationInput}
                id="account-verification"
                name="verification"
                autoComplete="off"
                autoCapitalize="none"
                spellCheck={false}
                aria-describedby="account-verification-help"
                required
                maxLength={1024}
                className={`mt-1.5 ${inputClass}`}
              />
              <p
                id="account-verification-help"
                role="status"
                className={`mt-1.5 text-sm leading-5 ${verification.isSuccess ? "text-[#2f5b45]" : "text-[#625a51]"}`}
              >
                {verification.isSuccess
                  ? zh
                    ? "验证邮件已发送，请粘贴邮件中的完整凭证。"
                    : "Email sent. Paste the full token from the message."
                  : zh
                    ? "请粘贴验证邮件中的完整凭证。"
                    : "Paste the full token from your verification email."}
              </p>
              {verification.isError && (
                <p role="alert" className="mt-1.5 text-sm leading-5 text-red-700">
                  {verification.error.message}
                </p>
              )}
            </div>
          )}

          <div>
            <label className={labelClass} htmlFor="account-password">
              {zh ? "密码" : "Password"}
            </label>
            <div className="relative mt-1.5">
              <input
                id="account-password"
                name="password"
                type={showPassword ? "text" : "password"}
                autoComplete={register ? "new-password" : "current-password"}
                required
                minLength={register ? 6 : 1}
                maxLength={72}
                aria-describedby={register ? "account-password-help" : undefined}
                className={`${inputClass} pr-12`}
              />
              <button
                type="button"
                onClick={() => setShowPassword((visible) => !visible)}
                aria-label={
                  showPassword
                    ? zh
                      ? "隐藏密码"
                      : "Hide password"
                    : zh
                      ? "显示密码"
                      : "Show password"
                }
                className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-md text-[#625a51] hover:bg-[var(--mc-canvas)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--mc-navy)]"
              >
                {showPassword ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
              </button>
            </div>
            {register && (
              <p id="account-password-help" className="mt-1.5 text-sm leading-5 text-[#625a51]">
                {zh ? "至少 6 个字符。" : "Use at least 6 characters."}
              </p>
            )}
          </div>

          {session.isError && (
            <p role="alert" className="rounded-md bg-red-50 px-3.5 py-2.5 text-sm text-red-800">
              {session.error.message}
            </p>
          )}
          <Button
            type="submit"
            className="mt-1 h-12 w-full rounded-md"
            disabled={session.isPending}
          >
            {session.isPending ? (zh ? "请稍候…" : "Please wait…") : title}
          </Button>
        </form>

        <p className="mt-5 border-t border-[var(--mc-border)] pt-4 text-center text-sm leading-6 text-[#625a51]">
          {register
            ? zh
              ? "已有账户？"
              : "Already have an account?"
            : zh
              ? "还没有账户？"
              : "New to KingCigar?"}{" "}
          <Link
            href={register ? accountPath : `${accountPath}?mode=register`}
            className="inline-block py-2 font-semibold text-[var(--mc-navy)] underline decoration-[#b79663] underline-offset-4 hover:decoration-current"
          >
            {register ? (zh ? "去登录" : "Sign in") : zh ? "创建账户" : "Create an account"}
          </Link>
        </p>
      </div>
    </section>
  );
}
