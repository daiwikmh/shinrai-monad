/**
 * x402 Payment Verification Tools for Service Agent
 * Handles payment verification and settlement via x402-stacks facilitator
 */

import { tool } from "ai";
import { z } from "zod";
import {
  verifyPayment,
  settlePayment,
  type PaymentPayloadV2,
  type PaymentRequirementsV2,
  STACKS_NETWORKS,
} from "@/lib/x402/stacks-payment";
import prisma from "@/lib/db";

export const verifyPaymentTool = tool({
  description: `Verify a payment received from a client agent via x402-stacks.
  This checks the signed Stacks transaction validity via the facilitator.
  Use this before providing service to ensure payment authorization is valid.`,
  inputSchema: z.object({
    sessionId: z.string().describe("The session ID for this payment"),
    paymentSignature: z.string().describe("The base64-encoded payment payload from the client"),
    expectedAmountMicroSTX: z.string().describe("The expected amount in microSTX"),
    payTo: z.string().describe("Expected recipient Stacks address"),
  }),
  execute: async ({ sessionId, paymentSignature, expectedAmountMicroSTX, payTo }) => {
    try {
      // Decode payment payload
      let paymentPayload: PaymentPayloadV2;
      try {
        paymentPayload = JSON.parse(
          Buffer.from(paymentSignature, "base64").toString("utf-8")
        );
      } catch {
        try {
          paymentPayload = JSON.parse(paymentSignature);
        } catch {
          return {
            success: false,
            verified: false,
            error: "Invalid payment payload format",
          };
        }
      }

      const paymentRequirements: PaymentRequirementsV2 = {
        scheme: "exact",
        network: STACKS_NETWORKS.TESTNET,
        amount: expectedAmountMicroSTX,
        asset: "STX",
        payTo,
        maxTimeoutSeconds: 300,
      };

      // Verify via facilitator
      const verifyResult = await verifyPayment(
        paymentPayload,
        paymentRequirements
      );

      if (!verifyResult.isValid) {
        return {
          success: false,
          verified: false,
          error: verifyResult.invalidReason || "Payment verification failed",
        };
      }

      return {
        success: true,
        verified: true,
        payer: verifyResult.payer,
        amount: expectedAmountMicroSTX,
        status: "verified",
        message: `Payment verified from ${verifyResult.payer}`,
      };
    } catch (error) {
      return {
        success: false,
        verified: false,
        error: error instanceof Error ? error.message : "Payment verification failed",
      };
    }
  },
});

export const settlePaymentTool = tool({
  description: `Settle a verified payment by broadcasting the transaction on Stacks.
  Use this after successfully completing the service to claim payment.`,
  inputSchema: z.object({
    paymentSignature: z.string().describe("The base64-encoded payment payload"),
    expectedAmountMicroSTX: z.string().describe("Expected amount in microSTX"),
    payTo: z.string().describe("Recipient Stacks address"),
    sessionId: z.string().describe("The session ID for tracking"),
  }),
  execute: async ({ paymentSignature, expectedAmountMicroSTX, payTo, sessionId }) => {
    try {
      // Decode payment payload
      let paymentPayload: PaymentPayloadV2;
      try {
        paymentPayload = JSON.parse(
          Buffer.from(paymentSignature, "base64").toString("utf-8")
        );
      } catch {
        paymentPayload = JSON.parse(paymentSignature);
      }

      const paymentRequirements: PaymentRequirementsV2 = {
        scheme: "exact",
        network: STACKS_NETWORKS.TESTNET,
        amount: expectedAmountMicroSTX,
        asset: "STX",
        payTo,
        maxTimeoutSeconds: 300,
      };

      // Settle via facilitator (broadcasts the transaction)
      const settlement = await settlePayment(
        paymentPayload,
        paymentRequirements
      );

      if (!settlement.success) {
        return {
          success: false,
          settled: false,
          error: settlement.errorReason || "Settlement failed",
        };
      }

      // Update session payment status
      await prisma.sessionStore.update({
        where: { sessionId },
        data: {
          paymentStatus: "settled",
          paymentTxHash: settlement.transaction,
          paymentExplorerUrl: `https://explorer.stacks.co/txid/${settlement.transaction}?chain=testnet`,
        },
      });

      return {
        success: true,
        settled: true,
        transactionHash: settlement.transaction,
        payer: settlement.payer,
        network: settlement.network,
        status: "settled",
        message: "Payment settled and broadcast on Stacks",
      };
    } catch (error) {
      return {
        success: false,
        settled: false,
        error: error instanceof Error ? error.message : "Payment settlement failed",
      };
    }
  },
});

export const refundPaymentTool = tool({
  description: `Mark a payment as refunded. Unsigned Stacks transactions expire naturally.
  Use this if service cannot be completed or in case of errors.`,
  inputSchema: z.object({
    sessionId: z.string().describe("The session ID to refund"),
    reason: z.string().describe("Reason for refund"),
  }),
  execute: async ({ sessionId, reason }) => {
    try {
      // Mark session as refunded in DB
      await prisma.sessionStore.update({
        where: { sessionId },
        data: {
          paymentStatus: "refunded",
        },
      });

      return {
        success: true,
        refunded: true,
        sessionId,
        reason,
        message: `Payment marked as refunded. Reason: ${reason}. Unsigned Stacks transactions expire naturally.`,
      };
    } catch (error) {
      return {
        success: false,
        refunded: false,
        error: error instanceof Error ? error.message : "Refund failed",
      };
    }
  },
});
