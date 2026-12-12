import { forgetReceipt } from "../checkout/receipt";

export const customerTokenKey = "kc.customer.session";
const referralKey = "kc.referral";

// A delayed 401 must not sign out a newer session.
export function clearCustomerSession(token: string | null): boolean {
  if (!token || sessionStorage.getItem(customerTokenKey) !== token) return false;
  sessionStorage.removeItem(customerTokenKey);
  forgetReceipt();
  return true;
}

export function captureReferral(search: string) {
  const params = new URLSearchParams(search);
  const source = params.get("utm_source")?.trim();
  if (source && source.length <= 100) {
    sessionStorage.setItem("utm_source", source);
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

export function readChannelSource() {
  captureReferral(window.location.search);
  return sessionStorage.getItem("utm_source") ?? "";
}
