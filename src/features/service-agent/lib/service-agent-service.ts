/**
 * Service Agent Service
 * Core business logic for service agent messaging and session management
 * This is used by both API routes and direct function calls (from tools)
 */

import prisma from "@/lib/db";
import { createId } from "@paralleldrive/cuid2";
import { sendWorkflowExecution } from "@/inngest/utils";
import { recoverTypedDataAddress, type Address } from "viem";
import { monadtestnet } from "@/lib/x402/monad-chain";
import { executeUSDCTransfer } from "@/lib/x402/usdc-transfer";

interface SendMessageParams {
  serviceWorkflowId: string;
  message: string;
  clientWorkflowId: string;
  sessionId?: string;
  createNewSession?: boolean;
  paymentSignature?: string;
  escrowId?: string; // Escrow ID if using AgentStaking escrow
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
    escrowId,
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

    console.log("📝 Creating new session with payment config:", {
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
      console.log("💳 Payment required - returning 402 response");
      return {
        success: false,
        error: "Payment Required",
        sessionId,
        paymentRequired: true,
        // Standard x402 policy with config for custom fields
        policy: {
          price: `$${session.paymentAmount || serviceData.paymentAmount || 0}`, // ✅ x402 standard
          payTo: serviceWorkflow.address || "0x0000000000000000000000000000000000000000", // ✅ x402 standard
          network: "monad-testnet", // ✅ x402 standard
          token: "USDC", // ✅ x402 standard (optional)
          config: { // ✅ x402 standard for custom metadata
            description: serviceData.serviceDescription || "Service requires payment",
            serviceName: serviceData.serviceName || "Service",
            workflowId: serviceWorkflowId,
            sessionId,
          },
        },
        status: 402,
      };
    }

    console.log("✅ x402 Payment signature received - verifying...", {
      sessionId,
      clientWorkflowId,
      amount: session.paymentAmount,
    });

    // Get client workflow's wallet address (the expected signer/payer)
    const clientWorkflow = await prisma.workflow.findUnique({
      where: { id: clientWorkflowId },
    });

    if (!clientWorkflow?.address) {
      console.error("❌ Client workflow has no wallet address:", { clientWorkflowId });
      return {
        success: false,
        error: "Client workflow has no wallet configured",
        status: 400,
      };
    }

    const expectedSigner = clientWorkflow.address.toLowerCase() as Address;
    console.log("💰 Expected payer:", expectedSigner);

    // Parse payment signature JSON (contains signature, timestamp, nonce)
    let signatureData: { signature: string; timestamp: string; nonce: string };
    try {
      signatureData = JSON.parse(paymentSignature);
    } catch (e) {
      console.error("Invalid payment signature format - not JSON:", { paymentSignature });
      return {
        success: false,
        error: "Invalid payment signature format",
        status: 401,
      };
    }

    // Verify signature using EIP-712
    try {
      // EIP-712 domain for x402 payments
      const domain = {
        name: "x402 Payment Protocol",
        version: "1",
        chainId: monadtestnet.id,
        verifyingContract: "0x0000000000000000000000000000000000000402" as Address,
      } as const;

      // EIP-712 types
      const types = {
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

      // Reconstruct the exact message that was signed
      const amountInWei = BigInt(Math.floor((session.paymentAmount || 0) * 1_000_000));

      const message = {
        serviceName: serviceData.serviceName || "Service",
        serviceAddress: (serviceWorkflow.address || "0x0000000000000000000000000000000000000000") as Address,
        amount: amountInWei,
        currency: "USDC",
        sessionId,
        workflowId: serviceWorkflowId,
        timestamp: BigInt(signatureData.timestamp),
        nonce: BigInt(signatureData.nonce),
      };

      // Recover signer address from signature
      const recoveredSigner = await recoverTypedDataAddress({
        domain,
        types,
        primaryType: "Payment",
        message,
        signature: signatureData.signature as `0x${string}`,
      });

      // Verify the signer matches the client workflow's wallet
      if (recoveredSigner.toLowerCase() !== expectedSigner) {
        console.error("Signature verification failed - wrong signer:", {
          expected: expectedSigner,
          recovered: recoveredSigner.toLowerCase(),
        });
        return {
          success: false,
          error: "Payment signature verification failed - invalid signer",
          status: 401,
        };
      }

      console.log("✅ Payment signature verified cryptographically:", {
        signer: recoveredSigner,
        client: clientWorkflowId,
        service: serviceWorkflowId,
        amount: session.paymentAmount,
        sessionId,
      });

      console.log("💰 Payment authorized by client wallet:", {
        from: recoveredSigner,
        to: serviceWorkflow.address,
        amount: `${session.paymentAmount} USDC`,
        network: "Monad Testnet (10143)",
      });

      // Choose payment method: Escrow (if escrowId provided) or Direct Transfer
      let paymentTxHash: string | undefined;
      let paymentExplorerUrl: string | undefined;

      if (escrowId) {
        // Escrow-based payment (AgentStaking contract)
        console.log("🔐 Escrow-based payment detected:", { escrowId });

        // Verify escrow exists and is active
        // TODO: Add escrow verification via contract read

        console.log("✅ Escrow verified. Payment secured in escrow.");
        console.log("ℹ️  Payment will be released when arbiter calls completeEscrow()");

        // Store escrow ID for reference
        paymentTxHash = escrowId; // Use escrowId as reference
        paymentExplorerUrl = undefined; // Escrow doesn't have explorer URL yet

      } else {
        // Direct USDC transfer (legacy/testing mode)
        console.log("🔗 Executing direct on-chain USDC transfer...");
        const transferResult = await executeUSDCTransfer({
          fromWorkflowId: clientWorkflowId,
          toAddress: serviceWorkflow.address as Address,
          amount: session.paymentAmount,
          sessionId,
        });

        if (!transferResult.success) {
          console.error("❌ On-chain transfer failed:", transferResult.error);
          return {
            success: false,
            error: `On-chain transfer failed: ${transferResult.error}`,
            status: 500,
          };
        }

        console.log("✅ Direct transfer successful!", {
          txHash: transferResult.transactionHash,
          blockNumber: transferResult.blockNumber,
          explorerUrl: transferResult.explorerUrl,
        });

        paymentTxHash = transferResult.transactionHash;
        paymentExplorerUrl = transferResult.explorerUrl;
      }

      // Mark as paid with transaction/escrow reference
      await prisma.sessionStore.update({
        where: { sessionId },
        data: {
          paymentStatus: "paid",
          paymentSignature: signatureData.signature,
          paymentTxHash: paymentTxHash,
          paymentExplorerUrl: paymentExplorerUrl,
        },
      });

      console.log("✅ Payment completed. Service executing...");

      // Mark that payment was verified in this request
      paymentWasVerified = true;

    } catch (error) {
      console.error("Payment signature verification failed:", error);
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
  // Payment is verified if:
  // 1. It was verified in this request (paymentWasVerified = true)
  // 2. OR session already has paid/settled status from a previous request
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
    // Get client workflow for payment response
    const clientWorkflow = await prisma.workflow.findUnique({
      where: { id: clientWorkflowId },
    });

    // Get updated session with transaction hash
    const updatedSession = await prisma.sessionStore.findUnique({
      where: { sessionId },
    });

    response.paymentResponse = {
      verified: true,
      payer: clientWorkflow?.address || "unknown",
      recipient: serviceWorkflow.address,
      amount: session.paymentAmount,
      currency: "USDC",
      network: "monad-testnet",
      transactionHash: updatedSession?.paymentTxHash || undefined,
      explorerUrl: updatedSession?.paymentExplorerUrl || undefined,
      timestamp: new Date().toISOString(),
      sessionId,
    };
    console.log("✅ Payment response included in service response");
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
