import { formatMinorToMajorInput, parseMajorToMinor } from "../../lib/money-input";

export function AgentFields({ maxBps = 10000 }: { maxBps?: number }) {
  return (
    <>
      <label>
        姓名
        <input className="ops-input" name="name" required minLength={2} maxLength={120} />
      </label>
      <label>
        邮箱
        <input className="ops-input" name="email" type="email" required />
      </label>
      <label>
        初始密码
        <input
          className="ops-input"
          name="password"
          type="password"
          autoComplete="new-password"
          required
          minLength={6}
          maxLength={72}
        />
      </label>
      <label>
        推广码
        <input
          className="ops-input"
          name="code"
          required
          minLength={3}
          maxLength={24}
          pattern="[A-Za-z0-9_\-]+"
        />
      </label>
      <CommissionRateField
        name="direct"
        label="分佣额度"
        basisPoints={Math.min(800, maxBps)}
        max={maxBps / 100}
      />
    </>
  );
}

export function readAgentFields(form: FormData) {
  return {
    display_name: String(form.get("name") ?? "").trim(),
    email: String(form.get("email") ?? "").trim(),
    password: String(form.get("password") ?? ""),
    agent_code: String(form.get("code") ?? "")
      .trim()
      .toUpperCase(),
    direct_commission_bps: readCommissionRate(form, "direct"),
    phone: "",
    wechat_id: "",
    payout_account: "",
  };
}

export function CommissionRateField({
  name,
  label,
  basisPoints,
  max,
}: {
  name: string;
  label: string;
  basisPoints: number;
  max: number;
}) {
  return (
    <label>
      {label}（%）
      <input
        className="ops-input"
        name={name}
        type="number"
        min={0}
        max={max}
        step="0.01"
        defaultValue={formatMinorToMajorInput(basisPoints)}
        required
      />
    </label>
  );
}

export function readCommissionRate(form: FormData, name: string): number {
  const rate = parseMajorToMinor(String(form.get(name) ?? ""));
  if (rate === null) throw new Error("请输入有效的佣金比例。");
  return rate;
}
