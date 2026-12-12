const storageKey = "kc.checkout.receipt";

export function randomKey(): string {
  return Array.from(crypto.getRandomValues(new Uint8Array(24)), (n) =>
    n.toString(16).padStart(2, "0"),
  ).join("");
}

interface Receipt {
  purchase: string;
  key: string;
  number?: string;
  issued: number;
}

let memoryReceipt: Receipt | undefined;

export function currentReceipt(): Receipt | undefined {
  try {
    const raw = sessionStorage.getItem(storageKey);
    const receipt: Partial<Receipt> = raw ? JSON.parse(raw) : memoryReceipt;
    if (
      receipt &&
      typeof receipt.issued === "number" &&
      Date.now() - receipt.issued < 86400000 &&
      typeof receipt.purchase === "string" &&
      typeof receipt.key === "string" &&
      (!receipt.number || typeof receipt.number === "string")
    ) {
      return {
        purchase: receipt.purchase,
        key: receipt.key,
        number: receipt.number,
        issued: receipt.issued,
      };
    }
  } catch {
    return memoryReceipt;
  }
  return undefined;
}

export function forgetReceipt() {
  memoryReceipt = undefined;
  try {
    sessionStorage.removeItem(storageKey);
  } catch {
    /* Private browsing. */
  }
}

function remember(receipt: Receipt) {
  memoryReceipt = receipt;
  try {
    sessionStorage.setItem(storageKey, JSON.stringify(receipt));
  } catch {
    /* Keep the in-memory copy. */
  }
}

export function startReceipt(purchase: string): string {
  const saved = currentReceipt();
  if (saved?.purchase === purchase) return saved.key;
  const key = randomKey();
  remember({ purchase, key, issued: Date.now() });
  return key;
}

export function finishReceipt(purchase: string, number: string) {
  const saved = currentReceipt();
  if (saved?.purchase === purchase) remember({ ...saved, number });
}
