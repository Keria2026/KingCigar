export const customerTokenKey = "kc.customer.session";
const referralKey = "kc.referral";
const campaignKeys = ["utm_source", "utm_campaign"] as const;

export function captureReferral(search: string) {
  const params = new URLSearchParams(search);
  for (const key of campaignKeys) {
    const value = params.get(key)?.trim();
    if (value && value.length <= (key === "utm_source" ? 100 : 80)) {
      sessionStorage.setItem(key, value);
    }
  }
  const code = params.get("ref")?.trim().toUpperCase();
  if (code && /^[A-Z0-9_-]{1,40}$/.test(code) && !localStorage.getItem(referralKey)) {
    localStorage.setItem(referralKey, code);
  }
}

export function readReferral() {
  captureReferral(window.location.search);
  return localStorage.getItem(referralKey) ?? "";
}

export function readCampaign() {
  captureReferral(window.location.search);
  return {
    utm_source: sessionStorage.getItem("utm_source") ?? "",
    utm_campaign: sessionStorage.getItem("utm_campaign") ?? "",
  };
}
