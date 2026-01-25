/**
 * Client Agent Tools Module
 *
 * This module exports tools for the client agent to interact with:
 * - Service Agent Discovery (via Agent Registry)
 * - x402 Payment Protocol Integration
 * - Service Agent Messaging with Session Management
 * - Payment Confirmation and Verification
 *
 * @module client-agent-tools
 */

import { listRegistryTool } from "./registry";
import { sendMessageTool, getMessageHistoryTool } from "./messaging";
import { confirmAndPayTool, verifyPaymentStatusTool } from "./payment";

/**
 * All Client Agent Tools
 * Use these tools to enable AI-powered service discovery, messaging, and payments
 */
export const allClientAgentTools = {
  // Registry Tools
  listRegistry: listRegistryTool,

  // Messaging Tools
  sendMessage: sendMessageTool,
  getMessageHistory: getMessageHistoryTool,

  // Payment Tools
  confirmAndPay: confirmAndPayTool,
  verifyPaymentStatus: verifyPaymentStatusTool,
};

export type ClientAgentTools = typeof allClientAgentTools;
