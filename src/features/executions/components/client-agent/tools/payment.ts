/**
 * x402 Payment Tools for Client Agent
 * Handles payment confirmation and signing for service agent access
 */

import { tool } from "ai";
import { z } from "zod";
import {
  sendMessageToServiceAgent,
  getSessionMessageHistory,
} from "@/features/service-agent/lib/service-agent-service";
import { generateX402PaymentSignature } from "@/lib/x402/payment-signer";
import { createPaymentEscrow } from "@/lib/x402/staking-service";

export const confirmAndPayTool = tool({
  description: `Confirm and pay for a service that requires payment (x402).
  This tool generates a payment signature and retries the message with payment authorization.
  Use this after receiving a 402 Payment Required response.

  For autonomous agents: Set autoApprove to true to auto-pay.
  For terminal/UI: Only set userApproved to true after user confirms.`,
  inputSchema: z.object({
    sessionId: z.string().describe("The session ID from the 402 response"),
    serviceWorkflowId: z.string().describe("The service agent's workflow ID"),
    message: z.string().describe("The original message to send after payment"),
    clientWorkflowId: z.string().describe("Your workflow ID (the client agent)"),
    policy: z.object({
      price: z.string().describe("Price in dollar format (e.g., '$0.01')"),
      payTo: z.string().describe("Service agent's wallet address"),
      network: z.string().describe("Blockchain network (e.g., 'monad-testnet')"),
      token: z.string().optional().describe("Token symbol (e.g., 'USDC')"),
      config: z.object({
        serviceName: z.string(),
        workflowId: z.string(),
        sessionId: z.string(),
        description: z.string().optional(),
      }).describe("Additional service metadata"),
    }).describe("The x402 payment policy from the 402 response"),
    userApproved: z.boolean().optional().default(false).describe("Whether the user/agent has approved the payment. Terminal UI sets this."),
    autoApprove: z.boolean().optional().default(false).describe("For autonomous agents: automatically approve payments under a threshold"),
  }),
  execute: async ({ sessionId, serviceWorkflowId, message, clientWorkflowId, policy, userApproved, autoApprove }) => {
    try {
      // Extract amount from x402 price format ("$0.01" -> 0.01)
      const amount = parseFloat(policy.price.replace('$', ''));
      const currency = policy.token || "USDC";
      const serviceName = policy.config.serviceName;

      // Auto-approve for autonomous agents
      // Terminal UI: userApproved must be true (set after user clicks "Approve")
      // Autonomous agents: autoApprove can be true for automatic payment
      const shouldApprove = userApproved || (autoApprove && amount <= 10); // Auto-approve up to $10

      if (!shouldApprove) {
        return {
          success: false,
          error: "Payment requires approval",
          requiresApproval: true,
          policy,
          message: `Payment of ${policy.price} ${currency} requires approval. Set userApproved: true or autoApprove: true.`,
        };
      }

      console.log(`💰 Payment approved (${autoApprove ? 'AUTO' : 'USER'}): ${policy.price} ${currency} to ${serviceName}`);

      // Create escrow for payment (locks funds until service completes)
      console.log("🔐 Creating payment escrow on-chain...");
      const escrowResult = await createPaymentEscrow({
        clientWorkflowId,
        serviceAgentAddress: policy.payTo,
        amount,
        sessionId,
      });

      if (!escrowResult.success) {
        console.error("❌ Escrow creation failed:", escrowResult.error);
        return {
          success: false,
          error: `Escrow creation failed: ${escrowResult.error}`,
        };
      }

      console.log("✅ Escrow created successfully!", {
        escrowId: escrowResult.escrowId,
        txHash: escrowResult.transactionHash,
      });

      // Generate EIP-712 payment signature for x402 protocol
      // Signed by CLIENT's wallet, paying to SERVICE's wallet
      const paymentSignature = await generateX402PaymentSignature(
        {
          serviceName: serviceName,
          amount: amount,
          currency: currency,
          paymentAddress: policy.payTo, // ✅ SERVICE agent's wallet address
          workflowId: serviceWorkflowId, // Service being paid (in message)
          sessionId,
        },
        clientWorkflowId // ✅ CLIENT agent's workflow ID (for private key lookup)
      );

      console.log("📤 x402: Sending message with escrow proof...");

      // Send message with payment signature and escrow proof
      const result = await sendMessageToServiceAgent({
        serviceWorkflowId,
        message,
        clientWorkflowId,
        sessionId,
        paymentSignature, // x402: PAYMENT-SIGNATURE (Base64-encoded in JSON)
        escrowId: escrowResult.escrowId, // Escrow proof
      });

      if (!result.success) {
        console.error("❌ Payment failed:", result.error);
        return {
          success: false,
          error: result.error || "Payment failed",
          paymentSignature,
        };
      }

      console.log("✅ x402: Payment verified. Service executing...");

      // x402: PAYMENT-RESPONSE received (includes transaction hash)
      const paymentResponse = result.paymentResponse || {
        verified: true,
        amount: amount,
        currency: currency,
      };

      // Build success message with escrow and transaction details
      let successMessage = `✅ Payment secured in escrow: ${policy.price} ${currency}`;
      successMessage += `\n\n🔐 Escrow ID: ${escrowResult.escrowId}`;
      if (escrowResult.transactionHash) {
        successMessage += `\n📜 Escrow TX: ${escrowResult.transactionHash}`;
        if (escrowResult.explorerUrl) {
          successMessage += `\n🔍 Explorer: ${escrowResult.explorerUrl}`;
        }
      }
      successMessage += `\n\n🚀 Service executing... Payment will be released upon completion.`;

      return {
        success: true,
        paid: true,
        amount: amount,
        currency: currency,
        sessionId: result.sessionId,
        messageId: result.messageId,
        paymentStatus: result.paymentStatus,
        escrowId: escrowResult.escrowId,
        escrowTransactionHash: escrowResult.transactionHash,
        explorerUrl: escrowResult.explorerUrl,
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
