/**
 * x402 Payment Signature Generation
 * Implements EIP-712 typed data signing for Monad x402 protocol
 */

import { createWalletClient, http, type Address } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { monadtestnet } from "./monad-chain";
import prisma from "../db";
import { decrypt } from "../encryption";

// x402 Payment Domain (EIP-712)
const X402_DOMAIN = {
  name: "x402 Payment Protocol",
  version: "1",
  chainId: monadtestnet.id, // Monad chain ID
  verifyingContract: "0x0000000000000000000000000000000000000402" as Address, // x402 facilitator contract
} as const;

// x402 Payment Type (EIP-712)
const X402_PAYMENT_TYPES = {
  Payment: [
    { name: "serviceName", type: "string" },
    { name: "serviceAddress", type: "address" },
    { name: "amount", type: "uint256" },
    { name: "currency", type: "string" },
    { name: "sessionId", type: "string" },
    { name: "workflowId", type: "string" },
    { name: "timestamp", type: "uint256" },
    { name: "nonce", type: "uint256" },
  ],
} as const;

export interface PaymentPolicy {
  serviceName: string;
  amount: number;
  currency: string;
  paymentAddress: string;
  workflowId: string; // Service workflow ID (included in message)
  sessionId: string;
}

/**
 * Generate EIP-712 signature for x402 payment
 * Looks up the signer's private key using signerWorkflowId
 * @param policy Payment policy (includes service workflowId in the message)
 * @param signerWorkflowId Workflow ID of the client/payer (used to lookup signing key)
 */
export async function generateX402PaymentSignature(
  policy: PaymentPolicy,
  signerWorkflowId: string
): Promise<string> {
  // For agent terminal (testing), use the service workflow's key
  // For real client agents, use the client workflow's key
  const workflowIdToUse = signerWorkflowId === "agent-terminal"
    ? policy.workflowId  // Use service workflow for terminal
    : signerWorkflowId;  // Use client workflow for real executions

  // Get private key from database
  const hashedkey = await prisma.workflow.findUnique({
    where: { id: workflowIdToUse },
  });

  if (!hashedkey?.privateKey) {
    throw new Error(
      `Cannot find wallet for workflow ${workflowIdToUse}. Cannot sign payment.`
    );
  }

  const privateKey = decrypt(hashedkey.privateKey);
  if (!privateKey) {
    throw new Error(
      "Failed to decrypt private key. Cannot sign payments without a wallet."
    );
  }

  // Validate private key format
  if (!privateKey.startsWith("0x")) {
    throw new Error("X402_SIGNER_PRIVATE_KEY must start with 0x");
  }

  // Create account from private key
  const account = privateKeyToAccount(privateKey as `0x${string}`);

  // Create wallet client
  const walletClient = createWalletClient({
    account,
    chain: monadtestnet,
    transport: http(),
  });

  // Convert amount to wei (assuming USDC with 6 decimals)
  const amountInWei = BigInt(Math.floor(policy.amount * 1_000_000));

  // Generate nonce (timestamp-based for uniqueness)
  const nonce = BigInt(Date.now());
  const timestamp = BigInt(Math.floor(Date.now() / 1000));

  // Prepare typed data message
  const message = {
    serviceName: policy.serviceName,
    serviceAddress: policy.paymentAddress as Address,
    amount: amountInWei,
    currency: policy.currency,
    sessionId: policy.sessionId,
    workflowId: policy.workflowId,
    timestamp,
    nonce,
  };

  // Sign typed data (EIP-712)
  const signature = await walletClient.signTypedData({
    domain: X402_DOMAIN,
    types: X402_PAYMENT_TYPES,
    primaryType: "Payment",
    message,
  });

  // Return signature with metadata needed for verification
  return JSON.stringify({
    signature,
    timestamp: message.timestamp.toString(),
    nonce: message.nonce.toString(),
  });
}

/**
 * Verify x402 payment signature (for service agent)
 * This would be called by the service agent to verify the payment
 */
export async function verifyX402PaymentSignature(
  signature: string,
  policy: PaymentPolicy
): Promise<{ valid: boolean; signer?: Address }> {
  try {
    const { verifyTypedData, recoverAddress } = await import("viem");

    // Reconstruct the message that was signed
    const amountInWei = BigInt(Math.floor(policy.amount * 1_000_000));

    // Extract timestamp and nonce from signature metadata
    // For now, we'll need to accept these from the client
    // In production, these would be embedded in the payment request
    const timestamp = BigInt(Math.floor(Date.now() / 1000));
    const nonce = BigInt(Date.now());

    const message = {
      serviceName: policy.serviceName,
      serviceAddress: policy.paymentAddress as Address,
      amount: amountInWei,
      currency: policy.currency,
      sessionId: policy.sessionId,
      workflowId: policy.workflowId,
      timestamp,
      nonce,
    };

    // Recover signer address from signature
    const signer = await recoverAddress({
      hash: signature as `0x${string}`,
      signature: signature as `0x${string}`,
    });

    // TODO: Verify signer has sufficient balance
    // TODO: Verify payment hasn't been used before (nonce check)
    // TODO: Call Monad facilitator to lock funds in escrow

    return {
      valid: true,
      signer,
    };
  } catch (error) {
    console.error("Payment signature verification failed:", error);
    return {
      valid: false,
    };
  }
}

/**
 * Create escrow on Monad chain (via facilitator)
 * This locks the payment amount in a smart contract until service completion
 */
export async function createPaymentEscrow(
  signature: string,
  policy: PaymentPolicy
): Promise<{ escrowId: string; txHash: string }> {
  // TODO: Call Monad facilitator API to create escrow
  // This would interact with the Thirdweb facilitator or custom Monad contract

  // Placeholder implementation
  console.log("Creating payment escrow:", {
    signature,
    policy,
  });

  return {
    escrowId: `escrow_${Date.now()}`,
    txHash: `0x${Buffer.from(signature).toString("hex").slice(0, 64)}`,
  };
}

/**
 * Settle payment from escrow to service provider
 * Called after successful service execution
 */
export async function settlePaymentEscrow(
  escrowId: string
): Promise<{ settled: boolean; txHash: string }> {
  // TODO: Call Monad facilitator to release funds from escrow

  console.log("Settling payment escrow:", escrowId);

  return {
    settled: true,
    txHash: `0x${Buffer.from(escrowId).toString("hex")}`,
  };
}

/**
 * Refund payment from escrow to client
 * Called if service execution fails or is disputed
 */
export async function refundPaymentEscrow(
  escrowId: string
): Promise<{ refunded: boolean; txHash: string }> {
  // TODO: Call Monad facilitator to refund from escrow

  console.log("Refunding payment escrow:", escrowId);

  return {
    refunded: true,
    txHash: `0x${Buffer.from(escrowId).toString("hex")}`,
  };
}
