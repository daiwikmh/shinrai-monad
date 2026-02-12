/**
 * Service Agent Messaging Tools
 * Allows AI to send messages to service agents and retrieve conversation history
 */

import { tool } from "ai";
import { z } from "zod";
import {
  sendMessageToServiceAgent,
  getSessionMessageHistory,
} from "@/features/service-agent/lib/service-agent-service";

export const sendMessageTool = tool({
  description: `Send a message to a service agent to request a service or continue a conversation.
  If payment is required, you'll receive a 402 response with payment details.
  Use the sessionId to maintain conversation context across multiple messages.

  IMPORTANT: serviceWorkflowId must be the actual workflowId field from the registry (e.g., "cmk123abc"), NOT the service name.`,
  inputSchema: z.object({
    serviceWorkflowId: z.string().describe("The workflowId field from the agent registry (NOT the name field). Example: 'cmkscdi4x0001y4iq7yi3llrk'"),
    message: z.string().describe("The message content to send to the service agent"),
    sessionId: z.string().optional().describe("Session ID for continuing an existing conversation. Leave empty for new sessions."),
    createNewSession: z.boolean().optional().describe("Force create a new session even if sessionId is provided"),
    clientWorkflowId: z.string().describe("Your workflow ID (the client agent)"),
  }),
  execute: async ({ serviceWorkflowId, message, sessionId, createNewSession, clientWorkflowId }) => {
    try {
      const result = await sendMessageToServiceAgent({
        serviceWorkflowId,
        message,
        clientWorkflowId,
        sessionId,
        createNewSession,
      });

      // Handle x402 payment required
      if (result.status === 402 && result.paymentRequired) {
        console.log("x402 payment required - result:", JSON.stringify(result, null, 2));
        console.log("x402 paymentRequirements:", JSON.stringify(result.paymentRequirements, null, 2));

        return {
          success: false,
          paymentRequired: true,
          sessionId: result.sessionId,
          paymentRequirements: result.paymentRequirements, // x402-stacks V2 payment requirements
          message: "Payment required to access this service. Use confirmAndPayTool to proceed.",
        };
      }

      if (!result.success) {
        return {
          success: false,
          error: result.error || "Failed to send message",
        };
      }

      return {
        success: true,
        sessionId: result.sessionId,
        messageId: result.messageId,
        paymentStatus: result.paymentStatus,
        message: result.message,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : "Failed to send message",
      };
    }
  },
});

export const getMessageHistoryTool = tool({
  description: `Retrieve the conversation history for a session with a service agent.
  Use this to review past messages and context.`,
  inputSchema: z.object({
    serviceWorkflowId: z.string().describe("The workflow ID of the service agent"),
    sessionId: z.string().describe("The session ID to retrieve history for"),
  }),
  execute: async ({ serviceWorkflowId, sessionId }) => {
    try {``
      const result = await getSessionMessageHistory(sessionId);

      if (!result.success) {
        return {
          success: false,
          error: result.error || "Failed to retrieve message history",
        };
      }

      return {
        success: true,
        sessionId: result.sessionId,
        session: result.session,
        messages: result.messages,
        messageCount: Array.isArray(result.messages) ? result.messages.length : 0,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : "Failed to retrieve message history",
      };
    }
  },
});
