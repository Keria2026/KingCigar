import { Button } from "@repo/ui";
import { useQueryClient } from "@tanstack/react-query";
import { type FormEvent, type ReactElement, useEffect, useState } from "react";
import { AdminDialog } from "../../components/ui/admin-dialog";
import { AdminSelect } from "../../components/ui/admin-select";
import { ADMIN_INPUT_CLASS } from "../../components/ui/input";
import { adminApiClient, type PaymentChannel } from "../../lib/api";

const PROVIDER_TYPES = [
  "hosted_demo",
  "alipay_global",
  "wechat_global",
  "stripe",
  "paypal",
  "custom_hosted",
  "manual_im",
] as const;

/** Dialog editor for configuring payment gateways (`alipay_global`, `wechat_global`, `stripe`, etc.). */
export function PaymentEditorDialog({
  open,
  channel,
  onClose,
}: {
  open: boolean;
  channel: PaymentChannel | null;
  onClose: () => void;
}): ReactElement {
  const queryClient = useQueryClient();
  const isEditing = channel !== null;

  const [code, setCode] = useState("");
  const [displayName, setDisplayName] = useState("");
  const [providerType, setProviderType] =
    useState<(typeof PROVIDER_TYPES)[number]>("alipay_global");
  const [mode, setMode] = useState<"sandbox" | "live">("sandbox");
  const [apiBaseUrl, setApiBaseUrl] = useState("");
  const [checkoutBaseUrl, setCheckoutBaseUrl] = useState("");
  const [publicKey, setPublicKey] = useState("");
  const [secretKey, setSecretKey] = useState("");
  const [webhookSecret, setWebhookSecret] = useState("");
  const [currenciesText, setCurrenciesText] = useState("HKD, USD");
  const [telegramUsername, setTelegramUsername] = useState("");
  const [whatsappNumber, setWhatsappNumber] = useState("");
  const [isEnabled, setIsEnabled] = useState(true);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const isManualIM = providerType === "manual_im";

  useEffect(() => {
    if (!open) {
      return;
    }
    if (channel) {
      setCode(channel.code);
      setDisplayName(channel.display_name);
      setProviderType(
        (PROVIDER_TYPES as readonly string[]).includes(channel.provider_type)
          ? (channel.provider_type as (typeof PROVIDER_TYPES)[number])
          : "custom_hosted",
      );
      setMode(channel.mode === "live" ? "live" : "sandbox");
      setApiBaseUrl(channel.api_base_url);
      setCheckoutBaseUrl(channel.checkout_base_url);
      setPublicKey(channel.public_key);
      setSecretKey("");
      setWebhookSecret("");
      setCurrenciesText(channel.supported_currencies.join(", "));
      setTelegramUsername(channel.config.telegram_username ?? "");
      setWhatsappNumber(channel.config.whatsapp_number ?? "");
      setIsEnabled(channel.is_enabled);
    } else {
      setCode("");
      setDisplayName("");
      setProviderType("alipay_global");
      setMode("sandbox");
      setApiBaseUrl("");
      setCheckoutBaseUrl("");
      setPublicKey("");
      setSecretKey("");
      setWebhookSecret("");
      setCurrenciesText("HKD, USD");
      setTelegramUsername("");
      setWhatsappNumber("");
      setIsEnabled(true);
    }
    setErrorMsg(null);
  }, [channel, open]);

  const handleSubmit = async (event: FormEvent<HTMLFormElement>): Promise<void> => {
    event.preventDefault();
    const currencies = currenciesText
      .split(",")
      .map((item) => item.trim().toUpperCase())
      .filter((item) => item.length === 3);
    const manualConfig = {
      telegram_username: telegramUsername.trim(),
      whatsapp_number: whatsappNumber.trim(),
    };

    const config: Record<string, string> = isManualIM
      ? manualConfig
      : providerType === "hosted_demo"
        ? {}
        : { ...channel?.config, redirect_external: String(Boolean(checkoutBaseUrl.trim())) };
    setSaving(true);
    setErrorMsg(null);
    try {
      if (isEditing && channel) {
        const res = await adminApiClient.PATCH("/v1/admin/payment-providers/{code}", {
          params: { path: { code: channel.code } },
          body: {
            display_name: displayName.trim(),
            provider_type: providerType,
            mode,
            api_base_url: apiBaseUrl.trim(),
            checkout_base_url: checkoutBaseUrl.trim(),
            public_key: publicKey.trim(),
            ...(secretKey.trim() ? { secret_key: secretKey.trim() } : {}),
            ...(webhookSecret.trim() ? { webhook_secret: webhookSecret.trim() } : {}),
            config,
            supported_currencies: currencies,
            is_enabled: isEnabled,
          },
        });
        if (res.error) {
          setErrorMsg(res.error.detail ?? "Update failed");
          return;
        }
      } else {
        const res = await adminApiClient.POST("/v1/admin/payment-providers", {
          body: {
            code: code.trim().toLowerCase(),
            display_name: displayName.trim(),
            provider_type: providerType,
            mode,
            api_base_url: apiBaseUrl.trim(),
            checkout_base_url: checkoutBaseUrl.trim(),
            public_key: publicKey.trim(),
            secret_key: secretKey.trim(),
            webhook_secret: webhookSecret.trim(),
            supported_currencies: currencies,
            config,
            is_enabled: isEnabled,
            sort_order: 20,
          },
        });
        if (res.error) {
          setErrorMsg(res.error.detail ?? "Creation failed");
          return;
        }
      }
      await queryClient.invalidateQueries({ queryKey: ["admin-payment-providers"] });
      await queryClient.invalidateQueries({ queryKey: ["admin-overview"] });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <AdminDialog
      open={open}
      onClose={onClose}
      title={isEditing ? `配置支付渠道 · ${channel?.code ?? ""}` : "新增支付渠道"}
    >
      <form onSubmit={(e) => void handleSubmit(e)} className="space-y-4 text-xs">
        {!isEditing ? (
          <label className="block">
            <span className="font-semibold text-[#0f2140]">渠道唯一编码 (code) *</span>
            <input
              required
              value={code}
              onChange={(event) => setCode(event.target.value)}
              placeholder="alipay_global"
              className={`${ADMIN_INPUT_CLASS} mt-1 font-mono`}
            />
          </label>
        ) : null}

        <label className="block">
          <span className="font-semibold text-[#0f2140]">前台展示名称 *</span>
          <input
            required
            value={displayName}
            onChange={(event) => setDisplayName(event.target.value)}
            className={`${ADMIN_INPUT_CLASS} mt-1`}
          />
        </label>

        <div className="grid grid-cols-2 gap-3">
          <AdminSelect
            label="驱动类型"
            value={providerType}
            onValueChange={setProviderType}
            options={PROVIDER_TYPES.map((type) => ({ value: type, label: type }))}
          />
          <AdminSelect
            label="运行环境"
            value={mode}
            onValueChange={setMode}
            options={[
              { value: "sandbox", label: "sandbox" },
              { value: "live", label: "live" },
            ]}
          />
        </div>

        {isManualIM ? (
          <>
            <label className="block">
              <span className="font-semibold text-[#0f2140]">Telegram 客服用户名</span>
              <input
                value={telegramUsername}
                onChange={(event) => setTelegramUsername(event.target.value)}
                placeholder="kingcigar_cs"
                className={`${ADMIN_INPUT_CLASS} mt-1 font-mono`}
              />
            </label>

            <label className="block">
              <span className="font-semibold text-[#0f2140]">WhatsApp 客服号码（含国际区号）</span>
              <input
                value={whatsappNumber}
                onChange={(event) => setWhatsappNumber(event.target.value)}
                placeholder="+41 79 000 00 00"
                className={`${ADMIN_INPUT_CLASS} mt-1 font-mono`}
              />
            </label>

            <p className="text-[11px] leading-relaxed text-slate-600">
              个人版无需网关密钥。客户下单后会看到上述客服入口并自动预填订单信息，由客服人工核实到账后，在订单详情中改为「已付款」。
            </p>
          </>
        ) : (
          <>
            <label className="block">
              <span className="font-semibold text-[#0f2140]">API 地址</span>
              <input
                value={apiBaseUrl}
                onChange={(event) => setApiBaseUrl(event.target.value)}
                className={`${ADMIN_INPUT_CLASS} mt-1 font-mono`}
              />
            </label>

            <label className="block">
              <span className="font-semibold text-[#0f2140]">托管收银台地址（HTTPS）</span>
              <input
                type="url"
                placeholder="https://…"
                value={checkoutBaseUrl}
                onChange={(event) => setCheckoutBaseUrl(event.target.value)}
                className={`${ADMIN_INPUT_CLASS} mt-1 font-mono`}
              />
            </label>

            <label className="block">
              <span className="font-semibold text-[#0f2140]">Merchant / Public Key</span>
              <input
                value={publicKey}
                onChange={(event) => setPublicKey(event.target.value)}
                className={`${ADMIN_INPUT_CLASS} mt-1 font-mono`}
              />
            </label>

            <div className="grid grid-cols-2 gap-3">
              <label className="block">
                <span className="font-semibold text-[#0f2140]">
                  API Secret {channel?.has_secret_key ? `(${channel.secret_key_masked})` : ""}
                </span>
                <input
                  type="password"
                  value={secretKey}
                  onChange={(event) => setSecretKey(event.target.value)}
                  placeholder={channel?.has_secret_key ? "留空保持现有密钥" : "输入 Secret Key"}
                  className={`${ADMIN_INPUT_CLASS} mt-1 font-mono`}
                />
              </label>
              <label className="block">
                <span className="font-semibold text-[#0f2140]">
                  Webhook Secret{" "}
                  {channel?.has_webhook_secret ? `(${channel.webhook_secret_masked})` : ""}
                </span>
                <input
                  type="password"
                  value={webhookSecret}
                  onChange={(event) => setWebhookSecret(event.target.value)}
                  placeholder={
                    channel?.has_webhook_secret ? "留空保持现有签名密钥" : "输入 Webhook Secret"
                  }
                  className={`${ADMIN_INPUT_CLASS} mt-1 font-mono`}
                />
              </label>
            </div>
          </>
        )}

        <label className="block">
          <span className="font-semibold text-[#0f2140]">支持付款币种</span>
          <input
            value={currenciesText}
            onChange={(event) => setCurrenciesText(event.target.value)}
            className={`${ADMIN_INPUT_CLASS} mt-1 font-mono`}
          />
        </label>

        <label className="flex items-center gap-2 font-semibold text-[#0f2140]">
          <input
            type="checkbox"
            className="admin-switch"
            checked={isEnabled}
            onChange={(event) => setIsEnabled(event.target.checked)}
          />
          <span>启用该渠道与 Webhook 验签路由</span>
        </label>

        {errorMsg ? <p className="text-xs font-semibold text-[#ab0000]">{errorMsg}</p> : null}

        <div className="flex justify-end gap-2 border-t pt-4">
          <Button type="button" variant="secondary" onClick={onClose}>
            取消
          </Button>
          <Button type="submit" disabled={saving}>
            {saving ? "保存中..." : "保存配置"}
          </Button>
        </div>
      </form>
    </AdminDialog>
  );
}
