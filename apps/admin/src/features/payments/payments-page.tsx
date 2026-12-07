import { GlassSlideToConfirm, toast } from "@repo/liquid-glass";
import { Button } from "@repo/ui";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, Trash2, Wrench } from "lucide-react";
import { type ReactElement, useState } from "react";
import { ActionDialog, AdminDialog } from "../../components/ui/admin-dialog";
import { Badge } from "../../components/ui/badge";
import { Card } from "../../components/ui/card";
import { PageGuideButton } from "../../components/ui/page-guide";
import { adminApiClient, type PaymentChannel } from "../../lib/api";
import { ADMIN_LABELS } from "../../lib/i18n";
import { useAdminLang } from "../layout/admin-shell";
import { ActionForm, requireSuccess } from "../operations/action-form";
import { PaymentEditorDialog } from "./payment-editor-dialog";

/** Payment gateway management page supporting live/sandbox driver diagnostics and activation. */
export function PaymentsPage(): ReactElement {
  const { lang } = useAdminLang();
  const copy = ADMIN_LABELS[lang].payments;
  const zh = lang === "zh";
  const queryClient = useQueryClient();

  const [dialogOpen, setDialogOpen] = useState(false);
  const [editingChannel, setEditingChannel] = useState<PaymentChannel | null>(null);
  const [diagnosticChannel, setDiagnosticChannel] = useState<PaymentChannel | null>(null);

  const channelsQuery = useQuery({
    queryKey: ["admin-payment-providers"],
    queryFn: async () => {
      const res = await adminApiClient.GET("/v1/admin/payment-providers");
      return res.data?.channels ?? [];
    },
  });

  const refreshChannels = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: ["admin-payment-providers"] }),
      queryClient.invalidateQueries({ queryKey: ["admin-overview"] }),
    ]);
  const diagnostics = useMutation({
    mutationFn: async (code: string) => {
      const result = await adminApiClient.POST("/v1/admin/payment-providers/{code}/test", {
        params: { path: { code } },
      });
      if (!result.data)
        throw new Error(result.error?.detail ?? (zh ? "连接检测失败" : "Connection check failed"));
      return result.data;
    },
  });

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold text-[#0f2140]">{copy.title}</h1>
          <PageGuideButton page="payments" />
        </div>
        <Button
          type="button"
          aria-haspopup="dialog"
          onClick={() => {
            setEditingChannel(null);
            setDialogOpen(true);
          }}
        >
          <Plus className="mr-1.5 h-4 w-4" aria-hidden="true" />
          {copy.newButton}
        </Button>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {(channelsQuery.data ?? []).map((ch) => {
          return (
            <Card key={ch.code}>
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <h2 className="text-base font-bold text-[#0f2140]">{ch.display_name}</h2>
                  </div>
                  <p className="mt-1 text-xs text-slate-600">
                    {ch.mode === "live"
                      ? lang === "zh"
                        ? "正式环境"
                        : "Live"
                      : lang === "zh"
                        ? "测试环境"
                        : "Test"}
                    {" · "}
                    {ch.supported_currencies.join(" / ")}
                  </p>
                </div>
                <Badge className="border-stone-200 bg-stone-50 text-slate-700">
                  {ch.is_active
                    ? copy.activeBadge
                    : ch.is_enabled
                      ? lang === "zh"
                        ? "启用"
                        : "Enabled"
                      : lang === "zh"
                        ? "停用"
                        : "Disabled"}
                </Badge>
              </div>

              <div className="mt-4 flex flex-wrap gap-2 border-t border-[#ece8df] pt-3">
                {ch.is_enabled && !ch.is_active ? (
                  <ActionDialog
                    title={`${copy.activateButton} · ${ch.display_name}`}
                    label={copy.activateButton}
                  >
                    {(close) => (
                      <div className="space-y-4">
                        <div className="rounded-lg border border-stone-200 bg-[#faf8f4] p-4 text-sm">
                          <p className="font-semibold text-[#0f2140]">{ch.display_name}</p>
                          <p className="mt-1 text-xs text-slate-600">
                            {zh
                              ? `切换后前台结账将使用 ${ch.code} (${ch.mode}) 通道。`
                              : `Storefront checkout will switch to ${ch.code} (${ch.mode}).`}
                          </p>
                        </div>
                        <GlassSlideToConfirm
                          size="md"
                          fillClassName="bg-[#0f2140] text-[#dcba83]"
                          pendingLabel={zh ? "正在切换默认网关…" : "Activating…"}
                          successLabel={zh ? "已设为当前网关" : "Gateway activated"}
                          errorLabel={zh ? "切换失败，请重试" : "Failed — retry"}
                          className="w-full"
                          onConfirm={async () => {
                            requireSuccess(
                              await adminApiClient.POST(
                                "/v1/admin/payment-providers/{code}/activate",
                                {
                                  params: { path: { code: ch.code } },
                                },
                              ),
                            );
                            await refreshChannels();
                            toast.success(zh ? "默认支付通道已切换" : "Default gateway updated", {
                              description: ch.display_name,
                            });
                            window.setTimeout(close, 260);
                          }}
                          onConfirmError={(err) => {
                            toast.error(
                              err instanceof Error
                                ? err.message
                                : zh
                                  ? "支付网关切换失败"
                                  : "Activation failed",
                            );
                          }}
                        >
                          {`${copy.activateButton} · ${ch.display_name}`}
                        </GlassSlideToConfirm>
                      </div>
                    )}
                  </ActionDialog>
                ) : null}
                <Button
                  type="button"
                  variant="secondary"
                  className="px-3 py-1.5 text-xs"
                  aria-haspopup="dialog"
                  onClick={() => {
                    setDiagnosticChannel(ch);
                    diagnostics.mutate(ch.code);
                  }}
                >
                  <Wrench className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
                  {copy.testButton}
                </Button>
                <Button
                  type="button"
                  variant="secondary"
                  className="px-3 py-1.5 text-xs"
                  aria-haspopup="dialog"
                  onClick={() => {
                    setEditingChannel(ch);
                    setDialogOpen(true);
                  }}
                >
                  {copy.editButton}
                </Button>
                {!ch.is_active && ch.code !== "hosted_demo" ? (
                  <ActionDialog
                    title={`${zh ? "删除支付渠道" : "Delete gateway"} · ${ch.display_name}`}
                    label={
                      <>
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>{zh ? "删除" : "Delete"}</span>
                      </>
                    }
                    variant="danger"
                  >
                    {(close) => (
                      <ActionForm
                        onSuccess={close}
                        label={zh ? "确认删除渠道" : "Confirm delete"}
                        submitVariant="danger"
                        successMessage={zh ? "自定义支付渠道已删除" : "Payment gateway deleted"}
                        refresh={refreshChannels}
                        action={async () => {
                          requireSuccess(
                            await adminApiClient.DELETE("/v1/admin/payment-providers/{code}", {
                              params: { path: { code: ch.code } },
                            }),
                          );
                        }}
                      >
                        <p className="col-span-full text-sm text-slate-700">
                          {zh
                            ? `确定删除未激活的自定义支付渠道「${ch.display_name}（${ch.code}）」吗？已成交历史订单记录不受影响。`
                            : `Delete inactive custom payment gateway "${ch.display_name} (${ch.code})"? Historical orders remain unaffected.`}
                        </p>
                      </ActionForm>
                    )}
                  </ActionDialog>
                ) : null}
              </div>
            </Card>
          );
        })}
      </div>

      <AdminDialog
        open={diagnosticChannel !== null}
        title={
          diagnosticChannel
            ? `${copy.testButton} · ${diagnosticChannel.display_name}`
            : copy.testButton
        }
        onClose={() => setDiagnosticChannel(null)}
      >
        {diagnostics.isPending && (
          <p role="status">{zh ? "正在检测连接…" : "Checking connection…"}</p>
        )}
        {diagnostics.isError && (
          <p role="alert" className="text-sm text-red-800">
            {diagnostics.error.message}
          </p>
        )}
        {diagnostics.data && (
          <div className="space-y-3 text-sm">
            <p
              role="status"
              className={
                diagnostics.data.ok
                  ? "font-semibold text-emerald-800"
                  : "font-semibold text-red-800"
              }
            >
              {diagnostics.data.ok
                ? zh
                  ? "检测通过"
                  : "Connection verified"
                : zh
                  ? "检测发现问题"
                  : "Connection issues found"}
            </p>
            <ul className="list-disc space-y-1 pl-5">
              {diagnostics.data.checks.map((check) => (
                <li key={check.name}>
                  {check.name} · {check.message}
                </li>
              ))}
            </ul>
          </div>
        )}
      </AdminDialog>

      <PaymentEditorDialog
        open={dialogOpen}
        channel={editingChannel}
        onClose={() => setDialogOpen(false)}
      />
    </div>
  );
}
