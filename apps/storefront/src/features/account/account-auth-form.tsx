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
  "h-11 w-full rounded-md border border-[var(--mc-border)] bg-white px-3.5 text-base text-[var(--mc-ink)] placeholder:text-[#8c8276] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[var(--mc-navy)]";
const labelClass = "block text-sm font-medium text-[var(--mc-ink)]";

const AUTH_COPY: Record<
  StoreLocale,
  {
    verificationSendFailed: string;
    createAccountFailed: string;
    signInFailed: string;
    createAccountTitle: string;
    signInTitle: string;
    registerSubtitle: string;
    signInSubtitle: string;
    nameLabel: string;
    emailLabel: string;
    sending: string;
    resendEmail: string;
    sendVerificationEmail: string;
    verificationTokenLabel: string;
    verificationSentHelp: string;
    verificationDefaultHelp: string;
    passwordLabel: string;
    hidePassword: string;
    showPassword: string;
    passwordHelp: string;
    pleaseWait: string;
    alreadyHaveAccount: string;
    newToStore: string;
    signInLink: string;
    createAccountLink: string;
  }
> = {
  zh: {
    verificationSendFailed: "验证邮件发送失败，请重试。",
    createAccountFailed: "无法创建账户，请检查填写的信息。",
    signInFailed: "无法登录，请检查邮箱和密码。",
    createAccountTitle: "创建账户",
    signInTitle: "登录账户",
    registerSubtitle: "验证邮箱后，即可在账户中查看订单。",
    signInSubtitle: "登录后查看订单和物流进度。",
    nameLabel: "姓名",
    emailLabel: "邮箱",
    sending: "发送中…",
    resendEmail: "重新发送",
    sendVerificationEmail: "发送验证邮件",
    verificationTokenLabel: "邮件验证凭证",
    verificationSentHelp: "验证邮件已发送，请粘贴邮件中的完整凭证。",
    verificationDefaultHelp: "请粘贴验证邮件中的完整凭证。",
    passwordLabel: "密码",
    hidePassword: "隐藏密码",
    showPassword: "显示密码",
    passwordHelp: "至少 6 个字符。",
    pleaseWait: "请稍候…",
    alreadyHaveAccount: "已有账户？",
    newToStore: "还没有账户？",
    signInLink: "去登录",
    createAccountLink: "创建账户",
  },
  en: {
    verificationSendFailed: "Could not send the verification email. Try again.",
    createAccountFailed: "Could not create your account. Check your details.",
    signInFailed: "Could not sign in. Check your email and password.",
    createAccountTitle: "Create an account",
    signInTitle: "Sign in",
    registerSubtitle: "Verify your email to view orders in your account.",
    signInSubtitle: "Sign in to view orders and track deliveries.",
    nameLabel: "Name",
    emailLabel: "Email",
    sending: "Sending…",
    resendEmail: "Resend email",
    sendVerificationEmail: "Send verification email",
    verificationTokenLabel: "Email verification token",
    verificationSentHelp: "Email sent. Paste the full token from the message.",
    verificationDefaultHelp: "Paste the full token from your verification email.",
    passwordLabel: "Password",
    hidePassword: "Hide password",
    showPassword: "Show password",
    passwordHelp: "Use at least 6 characters.",
    pleaseWait: "Please wait…",
    alreadyHaveAccount: "Already have an account?",
    newToStore: "New to 雪茄码头?",
    signInLink: "Sign in",
    createAccountLink: "Create an account",
  },
  ja: {
    verificationSendFailed: "確認メールを送信できませんでした。もう一度お試しください。",
    createAccountFailed: "アカウントを作成できませんでした。入力内容をご確認ください。",
    signInFailed: "ログインできませんでした。メールアドレスとパスワードをご確認ください。",
    createAccountTitle: "アカウント作成",
    signInTitle: "ログイン",
    registerSubtitle: "メール認証後、アカウントで注文履歴をご確認いただけます。",
    signInSubtitle: "ログインして注文状況や配送を追跡します。",
    nameLabel: "お名前",
    emailLabel: "メールアドレス",
    sending: "送信中…",
    resendEmail: "再送信する",
    sendVerificationEmail: "確認メールを送信",
    verificationTokenLabel: "メール認証トークン",
    verificationSentHelp: "確認メールを送信しました。記載されたトークンを貼り付けてください。",
    verificationDefaultHelp: "確認メールに記載されたトークンを貼り付けてください。",
    passwordLabel: "パスワード",
    hidePassword: "パスワードを隠す",
    showPassword: "パスワードを表示",
    passwordHelp: "6文字以上で入力してください。",
    pleaseWait: "お待ちください…",
    alreadyHaveAccount: "すでにアカウントをお持ちですか？",
    newToStore: "初めてのご利用ですか？",
    signInLink: "ログイン",
    createAccountLink: "アカウント作成",
  },
  ko: {
    verificationSendFailed: "인증 메일을 발송하지 못했습니다. 다시 시도해 주세요.",
    createAccountFailed: "계정을 생성할 수 없습니다. 입력 내용을 확인해 주세요.",
    signInFailed: "로그인할 수 없습니다. 이메일과 비밀번호를 확인해 주세요.",
    createAccountTitle: "계정 만들기",
    signInTitle: "로그인",
    registerSubtitle: "이메일 인증 후 계정에서 주문 내역을 확인할 수 있습니다.",
    signInSubtitle: "로그인하여 주문 및 배송 현황을 확인하세요.",
    nameLabel: "이름",
    emailLabel: "이메일",
    sending: "발송 중…",
    resendEmail: "다시 보내기",
    sendVerificationEmail: "인증 메일 발송",
    verificationTokenLabel: "이메일 인증 토큰",
    verificationSentHelp: "이메일이 발송되었습니다. 메일의 전체 토큰을 붙여넣으세요.",
    verificationDefaultHelp: "인증 메일에 포함된 전체 토큰을 붙여넣으세요.",
    passwordLabel: "비밀번호",
    hidePassword: "비밀번호 숨기기",
    showPassword: "비밀번호 표시",
    passwordHelp: "6자 이상 입력하세요.",
    pleaseWait: "잠시만 기다려 주세요…",
    alreadyHaveAccount: "이미 계정이 있으신가요?",
    newToStore: "처음이신가요?",
    signInLink: "로그인",
    createAccountLink: "계정 만들기",
  },
};

export function AccountAuthForm({
  locale,
  register,
  onAuthenticated,
}: {
  locale: StoreLocale;
  register: boolean;
  onAuthenticated: (token: string) => void;
}) {
  const t = AUTH_COPY[locale];
  const [showPassword, setShowPassword] = useState(false);
  const emailInput = useRef<HTMLInputElement>(null);
  const verificationInput = useRef<HTMLInputElement>(null);
  const client = getStoreApiClient();

  const verification = useMutation({
    mutationFn: async (email: string) => {
      const result = await client.POST("/v1/auth/customer/verification", { body: { email } });
      if (!result.response.ok) {
        throw new Error(result.error?.detail ?? t.verificationSendFailed);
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
        const fallback = register ? t.createAccountFailed : t.signInFailed;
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

  const title = register ? t.createAccountTitle : t.signInTitle;
  const accountPath = `/${locale}/account`;

  return (
    <section className="bg-[var(--mc-canvas)] px-4 py-8 sm:px-6 sm:py-14">
      <div className="mx-auto w-full max-w-[30rem] rounded-2xl border border-[var(--mc-border)] bg-white px-5 py-7 sm:px-9 sm:py-9">
        <header className="mb-6 text-center sm:mb-7">
          <h1 className="text-3xl leading-tight font-semibold sm:text-4xl">{title}</h1>
          <p className="mt-2 text-sm leading-6 text-[#625a51]">
            {register ? t.registerSubtitle : t.signInSubtitle}
          </p>
        </header>

        <form onSubmit={submit} className="grid gap-4" aria-busy={session.isPending}>
          {register && (
            <label className={labelClass}>
              {t.nameLabel}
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
              {t.emailLabel}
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
                  ? t.sending
                  : verification.isSuccess
                    ? t.resendEmail
                    : t.sendVerificationEmail}
              </Button>
            )}
          </div>

          {register && (
            <div>
              <label className={labelClass} htmlFor="account-verification">
                {t.verificationTokenLabel}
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
                {verification.isSuccess ? t.verificationSentHelp : t.verificationDefaultHelp}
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
              {t.passwordLabel}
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
                aria-label={showPassword ? t.hidePassword : t.showPassword}
                className="absolute inset-y-0 right-0 grid w-11 place-items-center rounded-r-md text-[#625a51] hover:bg-[var(--mc-canvas)] focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-[var(--mc-navy)]"
              >
                {showPassword ? <EyeOff size={18} aria-hidden /> : <Eye size={18} aria-hidden />}
              </button>
            </div>
            {register && (
              <p id="account-password-help" className="mt-1.5 text-sm leading-5 text-[#625a51]">
                {t.passwordHelp}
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
            {session.isPending ? t.pleaseWait : title}
          </Button>
        </form>

        <p className="mt-5 border-t border-[var(--mc-border)] pt-4 text-center text-sm leading-6 text-[#625a51]">
          {register ? t.alreadyHaveAccount : t.newToStore}{" "}
          <Link
            href={register ? accountPath : `${accountPath}?mode=register`}
            className="inline-block py-2 font-semibold text-[var(--mc-navy)] underline decoration-[#b79663] underline-offset-4 hover:decoration-current"
          >
            {register ? t.signInLink : t.createAccountLink}
          </Link>
        </p>
      </div>
    </section>
  );
}
