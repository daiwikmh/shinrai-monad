/**
 * Service Agent Tools Module
 *
 * This module exports tools for service agents to:
 * - Verify x402 payment signatures
 * - Interact with Monad escrow contract
 * - Settle payments on-chain
 * - Manage sessions and message history
 *
 * @module service-agent-tools
 */

import { verifyPaymentTool, settlePaymentTool, refundPaymentTool } from "./payment-verification";
import { getSessionContextTool, updateSessionStateTool, addMessageToSessionTool } from "./session-management";

/**
 * All Service Agent Tools
 * Use these tools to enable payment verification, settlement, and session management
 */
export const allServiceAgentTools = {
  // Payment Tools
  verifyPayment: verifyPaymentTool,
  settlePayment: settlePaymentTool,
  refundPayment: refundPaymentTool,

  // Session Management Tools
  getSessionContext: getSessionContextTool,
  updateSessionState: updateSessionStateTool,
  addMessageToSession: addMessageToSessionTool,
};

export type ServiceAgentTools = typeof allServiceAgentTools;
