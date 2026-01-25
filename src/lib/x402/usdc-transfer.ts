/**
 * On-Chain USDC Transfer Implementation
 * Executes actual USDC transfers on Monad testnet
 */

import { createWalletClient, createPublicClient, http, type Address, parseUnits, encodeFunctionData } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { monadtestnet } from "./monad-chain";
import { decrypt } from "../encryption";
import prisma from "../db";

// USDC Contract on Monad Testnet
const USDC_CONTRACT = "0x534b2f3A21130d7a60830c2Df862319e593943A3" as Address;

// USDC ERC-20 ABI (transfer function)
const USDC_ABI = [
  {
    name: "transfer",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [
      { name: "to", type: "address" },
      { name: "amount", type: "uint256" }
    ],
    outputs: [{ name: "", type: "bool" }]
  }
] as const;

export interface USDCTransferParams {
  fromWorkflowId: string;    // Client workflow ID (has private key)
  toAddress: string;          // Service wallet address
  amount: number;             // Amount in USDC (e.g., 5.0)
  sessionId: string;
}

export interface USDCTransferResult {
  success: boolean;
  transactionHash?: string;
  blockNumber?: bigint;
  from: string;
  to: string;
  amount: number;
  currency: string;
  network: string;
  explorerUrl?: string;
  error?: string;
}

/**
 * Execute USDC transfer on-chain
 * Uses client workflow's private key to sign and send transaction
 */
export async function executeUSDCTransfer(
  params: USDCTransferParams
): Promise<USDCTransferResult> {
  const { fromWorkflowId, toAddress, amount, sessionId } = params;

  try {
    console.log("💸 Starting on-chain USDC transfer:", {
      fromWorkflowId,
      toAddress,
      amount,
      sessionId,
    });

    // Get client workflow's private key
    const clientWorkflow = await prisma.workflow.findUnique({
      where: { id: fromWorkflowId },
    });

    if (!clientWorkflow?.privateKey) {
      return {
        success: false,
        error: "Client workflow not found or has no private key",
        from: "unknown",
        to: toAddress,
        amount,
        currency: "USDC",
        network: "monad-testnet",
      };
    }

    // Decrypt private key
    const privateKey = decrypt(clientWorkflow.privateKey);
    if (!privateKey) {
      return {
        success: false,
        error: "Failed to decrypt private key",
        from: clientWorkflow.address || "unknown",
        to: toAddress,
        amount,
        currency: "USDC",
        network: "monad-testnet",
      };
    }

    // Create account and wallet client
    const account = privateKeyToAccount(privateKey as `0x${string}`);
    const walletClient = createWalletClient({
      account,
      chain: monadtestnet,
      transport: http(),
    });

    console.log("💰 Wallet ready:", {
      from: account.address,
      to: toAddress,
      amount: `${amount} USDC`,
    });

    // Convert amount to USDC atomic units (6 decimals)
    const amountInAtomicUnits = parseUnits(amount.toString(), 6);

    console.log("💵 Transfer amount:", {
      usdc: amount,
      atomicUnits: amountInAtomicUnits.toString(),
    });

    // Encode transfer function call
    const data = encodeFunctionData({
      abi: USDC_ABI,
      functionName: "transfer",
      args: [toAddress as Address, amountInAtomicUnits],
    });

    console.log("📤 Sending transaction to Monad testnet...");

    // Send transaction with higher gas limit to avoid "Out of Gas" error
    const txHash = await walletClient.sendTransaction({
      to: USDC_CONTRACT,
      data,
      gas: 300000n, // Increased gas limit for USDC transfer
    });

    console.log("⏳ Transaction sent! Hash:", txHash);
    console.log("⏳ Waiting for confirmation...");

    // Create public client for reading blockchain state
    const publicClient = createPublicClient({
      chain: monadtestnet,
      transport: http(),
    });

    // Wait for transaction confirmation
    const receipt = await publicClient.waitForTransactionReceipt({
      hash: txHash,
      timeout: 60_000, // 60 seconds
    });

    console.log("📦 Transaction receipt:", {
      hash: txHash,
      blockNumber: receipt.blockNumber,
      status: receipt.status,
      gasUsed: receipt.gasUsed,
    });

    // Check if transaction succeeded
    if (receipt.status !== "success") {
      console.error("❌ Transaction FAILED on-chain!", {
        hash: txHash,
        status: receipt.status,
        explorerUrl: `https://testnet.monadvision.com/tx/${txHash}`,
      });
      return {
        success: false,
        error: `Transaction reverted. Check explorer: https://testnet.monadvision.com/tx/${txHash}`,
        transactionHash: txHash,
        from: account.address,
        to: toAddress,
        amount,
        currency: "USDC",
        network: "monad-testnet",
        explorerUrl: `https://testnet.monadvision.com/tx/${txHash}`,
      };
    }

    console.log("✅ Transaction SUCCEEDED on-chain!", {
      hash: txHash,
      blockNumber: receipt.blockNumber,
      explorerUrl: `https://testnet.monadvision.com/tx/${txHash}`,
    });

    return {
      success: true,
      transactionHash: txHash,
      blockNumber: receipt.blockNumber,
      from: account.address,
      to: toAddress,
      amount,
      currency: "USDC",
      network: "monad-testnet",
      explorerUrl: `https://explorer.monad.xyz/tx/${txHash}`,
    };

  } catch (error) {
    console.error("❌ USDC transfer failed:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Transfer failed",
      from: "unknown",
      to: toAddress,
      amount,
      currency: "USDC",
      network: "monad-testnet",
    };
  }
}
