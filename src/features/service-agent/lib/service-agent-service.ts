/**
 * Service Agent Service
 * Core business logic for service agent messaging and session management
 * Uses x402-stacks for payment verification and settlement
 */

import prisma from "@/lib/db";
import { createId } from "@paralleldrive/cuid2";
import { sendWorkflowExecution } from "@/inngest/utils";
import {
  verifyAndSettlePayment,
  microSTXtoSTX,
  STACKS_NETWORKS,
  type PaymentPayloadV2,
  type PaymentRequirementsV2,
} from "@/lib/x402/stacks-payment";

interface SendMessageParams {
  serviceWorkflowId: string;
  message: string;
  clientWorkflowId: string;
  sessionId?: string;
  createNewSession?: boolean;
  paymentSignature?: string;
}

interface Message {
  id: string;
  role: "client" | "service" | "system";
  content: string;
  timestamp: string;
  metadata?: Record<string, any>;
}

/**
 * Send a message to a service agent
 * Returns the response or a 402 payment required challenge
 */
export async function sendMessageToServiceAgent(params: SendMessageParams) {
  const {
    serviceWorkflowId,
    message,
    clientWorkflowId,
    sessionId: providedSessionId,
    createNewSession = false,
    paymentSignature,
  } = params;

  if (!message || !clientWorkflowId) {
    return {
      success: false,
      error: "Message and clientWorkflowId are required",
      status: 400,
    };
  }

  // Verify service workflow exists
  const serviceWorkflow = await prisma.workflow.findUnique({
    where: { id: serviceWorkflowId },
    include: {
      nodes: {
        where: { type: "SERVICE_AGENT_NODE" },
      },
    },
  });

  if (!serviceWorkflow || serviceWorkflow.nodes.length === 0) {
    return {
      success: false,
      error: "Service agent not found",
      status: 404,
    };
  }

  // Safely extract service data with multiple fallbacks
  const node = serviceWorkflow.nodes[0];
  if (!node || !node.data) {
    return {
      success: false,
      error: "Service agent node has no configuration data",
      status: 500,
    };
  }

  const serviceData = node.data as any;

  // Validate required service data fields
  if (!serviceData.serviceName || typeof serviceData.serviceName !== "string") {
    return {
      success: false,
      error: "Service agent configuration is incomplete. Missing or invalid serviceName.",
      debug: {
        hasData: !!node.data,
        dataKeys: node.data ? Object.keys(node.data) : [],
        serviceName: serviceData.serviceName,
      },
      status: 500,
    };
  }

  // Get or create session
  let sessionId = providedSessionId;
  let session;

  if (!sessionId || createNewSession) {
    // Create new session
    sessionId = createId();

    console.log("Creating new session with payment config:", {
      serviceWorkflowId,
      paymentRequired: serviceData.paymentRequired,
      paymentAmount: serviceData.paymentAmount,
      serviceName: serviceData.serviceName,
    });

    session = await prisma.sessionStore.create({
      data: {
        sessionId,
        chatId: createId(),
        active: true,
        clientWorkflowId,
        serviceWorkflowId,
        paymentRequired: serviceData.paymentRequired || false,
        paymentAmount: serviceData.paymentAmount || 0,
        paymentStatus: serviceData.paymentRequired ? "pending" : "none",
      },
    });

    // Create message store for session
    await prisma.messageStore.create({
      data: {
        sessionId,
        userId: clientWorkflowId,
        messages: [],
      },
    });
  } else {
    // Retrieve existing session
    session = await prisma.sessionStore.findUnique({
      where: { sessionId },
    });

    if (!session) {
      return {
        success: false,
        error: "Session not found",
        status: 404,
      };
    }

    if (!session.active) {
      return {
        success: false,
        error: "Session is inactive",
        status: 400,
      };
    }
  }

  // Track if payment was verified in this request
  let paymentWasVerified = false;

  // Check payment status - verify signature if provided
  if (session.paymentRequired && session.paymentStatus === "pending") {
    // If no payment signature provided, return 402 Payment Required
    if (!paymentSignature) {
      console.log("Payment required - returning 402 response");

      // Convert payment amount to microSTX for the x402 V2 format
      const amountMicroSTX = BigInt(Math.floor((session.paymentAmount || serviceData.paymentAmount || 0) * 1_000_000));

      return {
        success: false,
        error: "Payment Required",
        sessionId,
        paymentRequired: true,
        paymentRequirements: {
          scheme: "exact",
          network: STACKS_NETWORKS.TESTNET,
          amount: amountMicroSTX.toString(),
          asset: "STX",
          payTo: serviceWorkflow.address || "",
          maxTimeoutSeconds: 300,
          extra: {
            description: serviceData.serviceDescription || "Service requires payment",
            serviceName: serviceData.serviceName || "Service",
            workflowId: serviceWorkflowId,
            sessionId,
          },
        } satisfies PaymentRequirementsV2,
        status: 402,
      };
    }

    console.log("x402 Payment signature received - verifying...", {
      sessionId,
      clientWorkflowId,
      amount: session.paymentAmount,
    });

    // Parse payment payload (base64-encoded PaymentPayloadV2)
    let paymentPayload: PaymentPayloadV2;
    try {
      paymentPayload = JSON.parse(
        Buffer.from(paymentSignature, "base64").toString("utf-8")
      );
    } catch (e) {
      try {
        paymentPayload = JSON.parse(paymentSignature);
      } catch (e2) {
        console.error("Invalid payment payload format:", { paymentSignature });
        return {
          success: false,
          error: "Invalid payment payload format",
          status: 401,
        };
      }
    }

    // Build payment requirements for verification
    const amountMicroSTX = BigInt(Math.floor((session.paymentAmount || 0) * 1_000_000));
    const paymentRequirements: PaymentRequirementsV2 = {
      scheme: "exact",
      network: STACKS_NETWORKS.TESTNET,
      amount: amountMicroSTX.toString(),
      asset: "STX",
      payTo: serviceWorkflow.address || "",
      maxTimeoutSeconds: 300,
    };

    try {
      // Verify and settle via facilitator
      const settlementResult = await verifyAndSettlePayment(
        paymentPayload,
        paymentRequirements
      );

      if (!settlementResult.success) {
        console.error("Payment settlement failed:", settlementResult.errorReason);
        return {
          success: false,
          error: `Payment settlement failed: ${settlementResult.errorReason}`,
          status: 401,
        };
      }

      console.log("Payment settled successfully:", {
        txId: settlementResult.transaction,
        payer: settlementResult.payer,
        network: settlementResult.network,
      });

      // Mark as paid with transaction reference
      await prisma.sessionStore.update({
        where: { sessionId },
        data: {
          paymentStatus: "paid",
          paymentSignature: paymentSignature,
          paymentTxHash: settlementResult.transaction,
          paymentExplorerUrl: `https://explorer.stacks.co/txid/${settlementResult.transaction}?chain=testnet`,
        },
      });

      console.log("Payment completed. Service executing...");
      paymentWasVerified = true;

    } catch (error) {
      console.error("Payment verification failed:", error);
      return {
        success: false,
        error: `Payment verification failed: ${error instanceof Error ? error.message : 'Unknown error'}`,
        status: 401,
      };
    }
  }

  // Load message history
  const messageStore = await prisma.messageStore.findUnique({
    where: { sessionId },
  });

  const messageHistory = (messageStore?.messages as any[]) || [];

  // Add client message to history
  const clientMessage: Message = {
    id: createId(),
    role: "client",
    content: message,
    timestamp: new Date().toISOString(),
    metadata: {
      clientWorkflowId,
    },
  };

  messageHistory.push(clientMessage);

  // Update message store
  await prisma.messageStore.update({
    where: { sessionId },
    data: {
      messages: messageHistory,
      updatedAt: new Date(),
    },
  });

  // Trigger service agent workflow execution
  const isPaymentVerified = paymentWasVerified || session.paymentStatus === "paid" || session.paymentStatus === "settled";

  const executionResult = await sendWorkflowExecution({
    workflowId: serviceWorkflowId,
    initialData: {
      workflowId: serviceWorkflowId,
      sessionId,
      clientWorkflowId,
      messageHistory,
      currentMessage: message,
      paymentVerified: isPaymentVerified,
    },
  });

  // Add system message about workflow trigger
  const systemMessage: Message = {
    id: createId(),
    role: "system",
    content: `Service agent workflow triggered. Execution ID: ${executionResult}`,
    timestamp: new Date().toISOString(),
  };

  messageHistory.push(systemMessage);

  // Update with system message
  await prisma.messageStore.update({
    where: { sessionId },
    data: {
      messages: messageHistory,
    },
  });

  // Build response with payment confirmation if payment was just verified
  const response: any = {
    success: true,
    sessionId,
    messageId: clientMessage.id,
    message: "Message sent to service agent",
    paymentStatus: session.paymentStatus,
    executionTriggered: true,
    status: 200,
  };

  // If payment was just verified in this request, include payment response
  if (paymentWasVerified) {
    const clientWorkflow = await prisma.workflow.findUnique({
      where: { id: clientWorkflowId },
    });

    const updatedSession = await prisma.sessionStore.findUnique({
      where: { sessionId },
    });

    response.paymentResponse = {
      verified: true,
      payer: clientWorkflow?.address || "unknown",
      recipient: serviceWorkflow.address,
      amount: session.paymentAmount,
      currency: "STX",
      network: "stacks-testnet",
      transactionHash: updatedSession?.paymentTxHash || undefined,
      explorerUrl: updatedSession?.paymentExplorerUrl || undefined,
      timestamp: new Date().toISOString(),
      sessionId,
    };
    console.log("Payment response included in service response");
  }

  return response;
}

/**
 * Get message history for a session
 */
export async function getSessionMessageHistory(sessionId: string) {
  if (!sessionId) {
    return {
      success: false,
      error: "sessionId is required",
      status: 400,
    };
  }

  // Retrieve session
  const session = await prisma.sessionStore.findUnique({
    where: { sessionId },
  });

  if (!session) {
    return {
      success: false,
      error: "Session not found",
      status: 404,
    };
  }

  // Retrieve messages
  const messageStore = await prisma.messageStore.findUnique({
    where: { sessionId },
  });

  return {
    success: true,
    sessionId,
    session: {
      clientWorkflowId: session.clientWorkflowId,
      serviceWorkflowId: session.serviceWorkflowId,
      paymentRequired: session.paymentRequired,
      paymentAmount: session.paymentAmount,
      paymentStatus: session.paymentStatus,
      active: session.active,
      createdAt: session.createdAt,
    },
    messages: messageStore?.messages || [],
    status: 200,
  };
}
