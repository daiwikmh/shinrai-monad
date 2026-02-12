/**
 * x402 Payment Tools for Client Agent
 * Handles payment confirmation and signing for service agent access via Stacks/x402-stacks
 */

import { tool } from "ai";
import { z } from "zod";
import {
  sendMessageToServiceAgent,
  getSessionMessageHistory,
} from "@/features/service-agent/lib/service-agent-service";
import {
  microSTXtoSTX,
  STACKS_NETWORKS,
  type PaymentPayloadV2,
  type PaymentRequirementsV2,
} from "@/lib/x402/stacks-payment";
import { X402PaymentClient, createExpirationTimestamp } from "x402-stacks";
import { decrypt } from "@/lib/encryption";
import prisma from "@/lib/db";

export const confirmAndPayTool = tool({
  description: `Confirm and pay for a service that requires payment (x402-stacks).
  This tool signs a Stacks payment transaction and retries the message with payment authorization.
  Use this after receiving a 402 Payment Required response.

  For autonomous agents: Set autoApprove to true to auto-pay.
  For terminal/UI: Only set userApproved to true after user confirms.`,
  parameters: z.object({
    sessionId: z.string().describe("The session ID from the 402 response"),
    serviceWorkflowId: z.string().describe("The service agent's workflow ID"),
    message: z.string().describe("The original message to send after payment"),
    clientWorkflowId: z.string().describe("Your workflow ID (the client agent)"),
    paymentRequirements: z.object({
      scheme: z.string().describe("Payment scheme (e.g., 'exact')"),
      network: z.string().describe("Network in CAIP-2 format (e.g., 'stacks:2147483648')"),
      amount: z.string().describe("Amount in microSTX"),
      asset: z.string().describe("Asset identifier (e.g., 'STX')"),
      payTo: z.string().describe("Recipient Stacks address (ST...)"),
      maxTimeoutSeconds: z.number().optional().default(300),
      extra: z.record(z.any()).optional(),
    }).describe("The x402-stacks V2 payment requirements from the 402 response"),
    userApproved: z.boolean().optional().default(false).describe("Whether the user/agent has approved the payment. Terminal UI sets this."),
    autoApprove: z.boolean().optional().default(false).describe("For autonomous agents: automatically approve payments under a threshold"),
  }),
  execute: async ({ sessionId, serviceWorkflowId, message, clientWorkflowId, paymentRequirements, userApproved, autoApprove }) => {
    try {
      // Convert amount from microSTX to STX for display
      const amountSTX = microSTXtoSTX(paymentRequirements.amount);
      const amountNum = parseFloat(amountSTX);

      // Auto-approve for autonomous agents (up to 10 STX)
      const shouldApprove = userApproved || (autoApprove && amountNum <= 10);

      if (!shouldApprove) {
        return {
          success: false,
          error: "Payment requires approval",
          requiresApproval: true,
          paymentRequirements,
          message: `Payment of ${amountSTX} STX requires approval. Set userApproved: true or autoApprove: true.`,
        };
      }

      console.log(`Payment approved (${autoApprove ? 'AUTO' : 'USER'}): ${amountSTX} STX to ${paymentRequirements.extra?.serviceName || 'service'}`);

      // Load client's private key and create payment client
      const workflow = await prisma.workflow.findUnique({
        where: { id: clientWorkflowId },
      });

      if (!workflow?.privateKey) {
        return { success: false, error: "Client workflow not found or has no private key" };
      }

      const privateKey = decrypt(workflow.privateKey);
      if (!privateKey) {
        return { success: false, error: "Failed to decrypt private key" };
      }

      // Create x402 payment client and sign payment
      const paymentClient = new X402PaymentClient({
        privateKey,
        network: "testnet",
      });

      // Sign the payment (creates a signed Stacks transaction)
      const signResult = await paymentClient.signPayment({
        maxAmountRequired: paymentRequirements.amount,
        resource: `/api/service-agent/${serviceWorkflowId}`,
        payTo: paymentRequirements.payTo,
        network: "testnet",
        nonce: Date.now().toString(),
        expiresAt: createExpirationTimestamp(paymentRequirements.maxTimeoutSeconds || 300),
      });

      if (!signResult.success) {
        return {
          success: false,
          error: `Payment signing failed: ${signResult.error || "Unknown error"}`,
        };
      }

      // Construct V2 payment payload
      const paymentPayload: PaymentPayloadV2 = {
        x402Version: 2,
        accepted: paymentRequirements as PaymentRequirementsV2,
        payload: {
          transaction: signResult.signedTransaction,
        },
      };

      // Encode as base64 for transmission
      const encodedPayload = Buffer.from(JSON.stringify(paymentPayload)).toString("base64");

      console.log("x402-stacks: Sending message with signed payment...");

      // Send message with payment signature
      const result = await sendMessageToServiceAgent({
        serviceWorkflowId,
        message,
        clientWorkflowId,
        sessionId,
        paymentSignature: encodedPayload,
      });

      if (!result.success) {
        console.error("Payment failed:", result.error);
        return {
          success: false,
          error: result.error || "Payment failed",
        };
      }

      console.log("x402-stacks: Payment verified. Service executing...");

      const paymentResponse = result.paymentResponse || {
        verified: true,
        amount: amountSTX,
        currency: "STX",
      };

      let successMessage = `Payment completed: ${amountSTX} STX`;
      if (paymentResponse.transactionHash) {
        successMessage += `\nTransaction: ${paymentResponse.transactionHash}`;
        if (paymentResponse.explorerUrl) {
          successMessage += `\nExplorer: ${paymentResponse.explorerUrl}`;
        }
      }
      successMessage += `\nService executing... awaiting response.`;

      return {
        success: true,
        paid: true,
        amount: amountSTX,
        currency: "STX",
        sessionId: result.sessionId,
        messageId: result.messageId,
        paymentStatus: result.paymentStatus,
        transactionHash: paymentResponse.transactionHash,
        explorerUrl: paymentResponse.explorerUrl,
        message: successMessage,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : "Payment processing failed",
      };
    }
  },
});

export const verifyPaymentStatusTool = tool({
  description: `Check the payment status for a session.
  Use this to verify if payment has been settled or if there are any disputes.`,
  inputSchema: z.object({
    sessionId: z.string().describe("The session ID to check payment status for"),
    serviceWorkflowId: z.string().describe("The service agent's workflow ID"),
  }),
  execute: async ({ sessionId, serviceWorkflowId }) => {
    try {
      const result = await getSessionMessageHistory(sessionId);

      if (!result.success) {
        return {
          success: false,
          error: result.error || "Failed to verify payment status",
        };
      }

      return {
        success: true,
        sessionId,
        paymentStatus: result.session?.paymentStatus,
        paymentRequired: result.session?.paymentRequired,
        paymentAmount: result.session?.paymentAmount,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : "Failed to verify payment",
      };
    }
  },
});
