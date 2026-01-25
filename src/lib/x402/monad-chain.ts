/**
 * Monad Chain Configuration
 * Custom chain definition for viem
 */

import { defineChain } from "viem";

/**
 * Monad Devnet Chain
 * Testnet for Monad blockchain
 */
export const monadtestnet = defineChain({
  id: 10143, // Monad testnet chain ID
  name: "Monad Testnet",
  nativeCurrency: {
    decimals: 18,
    name: "Monad",
    symbol: "MON",
  },
  rpcUrls: {
    default: {
      http: ["https://rpc-testnet.monadinfra.com"],
    },
    public: {
      http: ["https://rpc-testnet.monadinfra.com"],
    },
  },
  blockExplorers: {
    default: {
      name: "Monad Explorer",
      url: "https://explorer.testnet.monad.xyz",
    },
  },
  testnet: true,
});

/**
 * Monad Mainnet Chain (when available)
 */
export const monadMainnet = defineChain({
  id: 42069, // Placeholder - will be updated when mainnet launches
  name: "Monad",
  nativeCurrency: {
    decimals: 18,
    name: "Monad",
    symbol: "MON",
  },
  rpcUrls: {
    default: {
      http: ["https://rpc.monad.xyz"], // Placeholder
    },
    public: {
      http: ["https://rpc.monad.xyz"], // Placeholder
    },
  },
  blockExplorers: {
    default: {
      name: "Monad Explorer",
      url: "https://explorer.monad.xyz", // Placeholder
    },
  },
  testnet: false,
});
