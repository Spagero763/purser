"use client";

import { type Address, type EIP1193Provider, createWalletClient, custom } from "viem";
import { celo } from "viem/chains";

declare global {
  interface Window {
    ethereum?: EIP1193Provider;
  }
}

export async function connect() {
  const provider = window.ethereum;
  if (!provider) throw new Error("Open this page in a wallet's browser, or install MetaMask.");
  const wallet = createWalletClient({ chain: celo, transport: custom(provider) });
  const [account] = await wallet.requestAddresses();
  try {
    await wallet.switchChain({ id: celo.id });
  } catch {
    await wallet.addChain({ chain: celo });
  }
  return { wallet, account: account as Address };
}

// Wallets answer with long objects; people need one sentence.
export function plain(e: unknown): string {
  const text = e instanceof Error ? (e as { shortMessage?: string }).shortMessage ?? e.message : String(e);
  if (/user rejected|denied|rejected the request/i.test(text)) return "You declined it in the wallet.";
  if (/insufficient funds|exceeds balance/i.test(text)) return "The wallet does not hold enough CELO for gas.";
  if (/OverFeed/.test(text)) return "That is more than the budget may take in today.";
  if (/OverCeiling/.test(text)) return "That would take the budget past its ceiling.";
  if (/NotOwner/.test(text)) return "Only the budget's owner can do that.";
  return text.split("\n")[0].slice(0, 160);
}
