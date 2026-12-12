"use client";

import { Button } from "@repo/ui";
import { useMutation } from "@tanstack/react-query";
import { Eye, EyeOff } from "lucide-react";
import Link from "next/link";
import { type FormEvent, useEffect, useRef, useState } from "react";
import type { StoreLocale } from "../../i18n/config";
import { getStoreApiClient } from "../../lib/api";
import { consumeReferral, readReferral } from "./session";
import { TurnstileWidget } from "./turnstile-widget";

const inputClass =
  "h-11 min-w-0 w-full rounded-md border border-[var(--mc-border)] bg-white px-3.5 text-base text-[var(--mc-ink)] placeholder:text-[#8c8276] focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-[var(--mc-navy)]";
const labelClass = "block min-w-0 text-sm font-medium text-[var(--mc-ink)]";
const CODE_COOLDOWN_MS = 60_000;
const TURNSTILE_SITE_KEY = process.env.NEXT_PUBLIC_TURNSTILE_SITE_KEY ?? "";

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
    resendIn: string;
    sendVerificationEmail: string;
    verificationCodeLabel: string;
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
    verificationSendFailed: "验证码发送失败，请重试。",
    createAccountFailed: "无法创建账户，请检查填写的信息。",
    signInFailed: "无法登录，请检查邮箱和密码。",
    createAccountTitle: "创建账户",
    signInTitle: "登录账户",
    registerSubtitle: "验证邮箱后，即可在账户中查看订单。",
    signInSubtitle: "登录后查看订单和物流进度。",
    nameLabel: "姓名",
    emailLabel: "邮箱",
    sending: "发送中…",
    resendEmail: "重新发送验证码",
    resendIn: "{seconds} 秒后可重发",
    sendVerificationEmail: "发送验证码",
    verificationCodeLabel: "邮箱验证码",
    verificationSentHelp: "验证码已发送至邮箱，15 分钟内有效。",
    verificationDefaultHelp: "获取 6 位数字验证码，每 60 秒可获取一次。",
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
    verificationSendFailed: "Could not send the code. Try again.",
    createAccountFailed: "Could not create your account. Check your details.",
    signInFailed: "Could not sign in. Check your email and password.",
    createAccountTitle: "Create an account",
    signInTitle: "Sign in",
    registerSubtitle: "Verify your email to view orders in your account.",
    signInSubtitle: "Sign in to view orders and track deliveries.",
    nameLabel: "Name",
    emailLabel: "Email",
    sending: "Sending…",
    resendEmail: "Resend code",
    resendIn: "Resend in {seconds}s",
    sendVerificationEmail: "Send code",
    verificationCodeLabel: "Email verification code",
    verificationSentHelp: "Code sent. It is valid for 15 minutes.",
    verificationDefaultHelp:
      "We'll email a 6-digit code. You can request a new one every 60 seconds.",
    passwordLabel: "Password",
    hidePassword: "Hide password",
    showPassword: "Show password",
    passwordHelp: "Use at least 6 characters.",
    pleaseWait: "Please wait…",
    alreadyHaveAccount: "Already have an account?",
    newToStore: "New to CIGAR WHARF?",
    signInLink: "Sign in",
    createAccountLink: "Create an account",
  },
  ja: {
    verificationSendFailed: "確認コードを送信できませんでした。もう一度お試しください。",
    createAccountFailed: "アカウントを作成できませんでした。入力内容をご確認ください。",
    signInFailed: "ログインできませんでした。メールアドレスとパスワードをご確認ください。",
    createAccountTitle: "アカウント作成",
    signInTitle: "ログイン",
    registerSubtitle: "メール認証後、アカウントで注文履歴をご確認いただけます。",
    signInSubtitle: "ログインして注文状況や配送を追跡します。",
    nameLabel: "お名前",
    emailLabel: "メールアドレス",
    sending: "送信中…",
    resendEmail: "コードを再送信する",
    resendIn: "{seconds} 秒後に再送信",
    sendVerificationEmail: "確認コードを送信",
    verificationCodeLabel: "メール確認コード",
    verificationSentHelp: "確認コードをメールで送信しました。有効期限は15分です。",
    verificationDefaultHelp: "6桁の数字コードをメールでお送りします。60秒ごとに再取得できます。",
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
    verificationSendFailed: "인증 코드를 발송하지 못했습니다. 다시 시도해 주세요.",
    createAccountFailed: "계정을 생성할 수 없습니다. 입력 내용을 확인해 주세요.",
    signInFailed: "로그인할 수 없습니다. 이메일과 비밀번호를 확인해 주세요.",
    createAccountTitle: "계정 만들기",
    signInTitle: "로그인",
    registerSubtitle: "이메일 인증 후 계정에서 주문 내역을 확인할 수 있습니다.",
    signInSubtitle: "로그인하여 주문 및 배송 현황을 확인하세요.",
    nameLabel: "이름",
    emailLabel: "이메일",
    sending: "발송 중…",
    resendEmail: "코드 다시 보내기",
    resendIn: "{seconds}초 후 재전송",
    sendVerificationEmail: "인증 코드 발송",
    verificationCodeLabel: "이메일 인증 코드",
    verificationSentHelp: "인증 코드를 이메일로 보냈습니다. 15분간 유효합니다.",
    verificationDefaultHelp:
      "6자리 숫자 인증 코드를 이메일로 보내드립니다. 60초마다 재요청할 수 있습니다.",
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
  const [captchaToken, setCaptchaToken] = useState<string | null>(null);
  const [captchaReset, setCaptchaReset] = useState(0);
  const [cooldownUntil, setCooldownUntil] = useState(0);
  const [now, setNow] = useState(0);
  const client = getStoreApiClient();

  const secondsLeft = Math.max(0, Math.ceil((cooldownUntil - now) / 1000));

  useEffect(() => {
    if (cooldownUntil <= Date.now()) return;
    const timer = window.setInterval(() => {
      const current = Date.now();
      setNow(current);
      if (current >= cooldownUntil) window.clearInterval(timer);
    }, 1000);
    return () => window.clearInterval(timer);
  }, [cooldownUntil]);

  function startCooldown() {
    const current = Date.now();
    setNow(current);
    setCooldownUntil(current + CODE_COOLDOWN_MS);
  }

  const verification = useMutation({
    mutationFn: async ({ email, captcha }: { email: string; captcha: string | null }) => {
      const result = await client.POST("/v1/auth/customer/verification", {
        body: { email, captcha_token: captcha ?? "" },
      });
      if (!result.response.ok) {
        throw Object.assign(new Error(result.error?.detail ?? t.verificationSendFailed), {
          status: result.response.status,
        });
      }
    },
    onSuccess: startCooldown,
    onError: (error) => {
      if ((error as Error & { status?: number }).status === 429) startCooldown();
    },
    onSettled: () => {
      setCaptchaToken(null);
      setCaptchaReset((count) => count + 1);
    },
  });

  const session = useMutation({
    mutationFn: async (form: FormData) => {
      const credentials = {
        email: String(form.get("email") ?? "").trim(),
        password: String(form.get("password") ?? ""),
      };
      const referral = register ? readReferral() : "";
      const result = register
        ? await client.POST("/v1/auth/customer/register", {
            body: {
              ...credentials,
              full_name: String(form.get("name") ?? "").trim(),
              phone: "",
              referral_code: referral,
              verification_code: String(form.get("verification_code") ?? "").trim(),
            },
          })
        : await client.POST("/v1/auth/customer/login", { body: credentials });
      if (!result.data) {
        const fallback = register ? t.createAccountFailed : t.signInFailed;
        throw new Error(result.error?.detail ?? fallback);
      }
      consumeReferral(referral);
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

        <form
          onSubmit={submit}
          className="account-auth grid min-w-0 grid-cols-1 gap-4"
          aria-busy={session.isPending}
        >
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
            className={`grid grid-cols-1 items-end gap-2 ${register ? "min-[440px]:grid-cols-[minmax(0,1fr)_auto]" : ""}`}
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
                  setCooldownUntil(0);
                  if (verificationInput.current) verificationInput.current.value = "";
                }}
                className={`mt-1.5 ${inputClass}`}
              />
            </label>
            {register && (
              <Button
                variant="secondary"
                className="h-11 max-w-full overflow-clip rounded-md px-3.5"
                disabled={
                  verification.isPending ||
                  session.isPending ||
                  secondsLeft > 0 ||
                  (Boolean(TURNSTILE_SITE_KEY) && !captchaToken)
                }
                onClick={() => {
                  const field = emailInput.current;
                  if (field?.reportValidity())
                    verification.mutate({ email: field.value.trim(), captcha: captchaToken });
                }}
              >
                {verification.isPending
                  ? t.sending
                  : secondsLeft > 0
                    ? t.resendIn.replace("{seconds}", String(secondsLeft))
                    : verification.isSuccess
                      ? t.resendEmail
                      : t.sendVerificationEmail}
              </Button>
            )}
          </div>

          {register && TURNSTILE_SITE_KEY && (
            <TurnstileWidget
              siteKey={TURNSTILE_SITE_KEY}
              resetKey={captchaReset}
              onToken={setCaptchaToken}
            />
          )}

          {register && (
            <div>
              <label className={labelClass} htmlFor="account-verification-code">
                {t.verificationCodeLabel}
              </label>
              <input
                ref={verificationInput}
                id="account-verification-code"
                name="verification_code"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{6}"
                aria-describedby="account-verification-help"
                required
                minLength={6}
                maxLength={6}
                className={`mt-1.5 tracking-[0.3em] ${inputClass}`}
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
            className="mt-1 h-12 w-full overflow-clip rounded-md"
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
