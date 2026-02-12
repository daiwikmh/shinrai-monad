/**
 * x402 Stacks Payment Integration
 * Core wrapper around x402-stacks for wallet loading, payment signing, and settlement
 */

import {
  privateKeyToAccount,
  createPaymentClient,
  encodePaymentPayload,
  decodePaymentRequired,
  decodePaymentResponse,
  X402PaymentVerifier,
  createVerifier,
  generateKeypair,
  STXtoMicroSTX,
  microSTXtoSTX,
  getExplorerURL,
  STACKS_NETWORKS,
  type PaymentRequirementsV2,
  type PaymentPayloadV2,
  type VerifyResponseV2,
  type SettlementResponseV2,
  type StacksAccount,
} from "x402-stacks";
import type { AxiosInstance } from "axios";
import prisma from "../db";
import { decrypt } from "../encryption";

// Re-export commonly used utilities
export {
  generateKeypair,
  STXtoMicroSTX,
  microSTXtoSTX,
  getExplorerURL,
  privateKeyToAccount,
  createPaymentClient,
  encodePaymentPayload,
  decodePaymentRequired,
  decodePaymentResponse,
  createVerifier,
  STACKS_NETWORKS,
};

// Re-export types
export type {
  PaymentRequirementsV2,
  PaymentPayloadV2,
  VerifyResponseV2,
  SettlementResponseV2,
  StacksAccount,
};

/**
 * Load a Stacks account from a workflow's encrypted private key
 */
export async function loadAccountFromWorkflow(
  workflowId: string
): Promise<StacksAccount> {
  const workflow = await prisma.workflow.findUnique({
    where: { id: workflowId },
  });

  if (!workflow?.privateKey) {
    throw new Error(`Workflow ${workflowId} not found or has no private key`);
  }

  const privateKey = decrypt(workflow.privateKey);
  if (!privateKey) {
    throw new Error(`Failed to decrypt private key for workflow ${workflowId}`);
  }

  return privateKeyToAccount(privateKey, "testnet");
}

/**
 * Create a payment-enabled axios instance for a workflow
 */
export async function createPaymentAxiosForWorkflow(
  workflowId: string
): Promise<AxiosInstance> {
  const account = await loadAccountFromWorkflow(workflowId);
  return createPaymentClient(account);
}

/**
 * Verify and settle a payment using the x402 facilitator
 */
export async function verifyAndSettlePayment(
  paymentPayload: PaymentPayloadV2,
  paymentRequirements: PaymentRequirementsV2,
  facilitatorUrl?: string
): Promise<SettlementResponseV2> {
  const verifier = createVerifier(facilitatorUrl);
  return verifier.verifyAndSettle(paymentPayload, { paymentRequirements });
}

/**
 * Verify a payment without settling
 */
export async function verifyPayment(
  paymentPayload: PaymentPayloadV2,
  paymentRequirements: PaymentRequirementsV2,
  facilitatorUrl?: string
): Promise<VerifyResponseV2> {
  const verifier = createVerifier(facilitatorUrl);
  return verifier.verify(paymentPayload, { paymentRequirements });
}

/**
 * Settle a verified payment
 */
export async function settlePayment(
  paymentPayload: PaymentPayloadV2,
  paymentRequirements: PaymentRequirementsV2,
  facilitatorUrl?: string
): Promise<SettlementResponseV2> {
  const verifier = createVerifier(facilitatorUrl);
  return verifier.settle(paymentPayload, { paymentRequirements });
}
