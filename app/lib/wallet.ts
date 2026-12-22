/** Injected browser wallets (Phantom, Solflare) — no adapter dependency. */
export interface InjectedWallet {
  name: string;
  icon?: string;
  provider: any;
}

export function detectWallets(): InjectedWallet[] {
  if (typeof window === "undefined") return [];
  const w = window as any;
  const out: InjectedWallet[] = [];
  const phantom = w.phantom?.solana ?? (w.solana?.isPhantom ? w.solana : null);
  const solflare = w.solflare ?? (w.solana?.isSolflare ? w.solana : null);
  if (phantom?.connect)
    out.push({ name: "Phantom", icon: "/wallets/phantom.svg", provider: phantom });
  if (solflare?.connect)
    out.push({ name: "Solflare", icon: "/wallets/solflare.svg", provider: solflare });
  // Generic fallback if neither flag matched but something is injected
  if (out.length === 0 && w.solana?.connect)
    out.push({ name: "Wallet", provider: w.solana });
  return out;
}
