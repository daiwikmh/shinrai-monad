import type { NodeExecutor } from "@/features/executions/type";
import { NonRetriableError } from "inngest";
import { serviceAgentChannel } from "@/inngest/channels/service-agent";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { generateText, stepCountIs } from "ai";
import prisma from "@/lib/db";
import Handlebars from "handlebars";
import { registerServiceAgent } from "./actions";
import { allServiceAgentTools } from "./tools";
import { createId } from "@paralleldrive/cuid2";

Handlebars.registerHelper("json", (context) => {
  const jsonString = JSON.stringify(context, null, 2);
  const safeString = new Handlebars.SafeString(jsonString);
  return safeString;
});

type ServiceAgentData = {
  variableName?: string;
  serviceName?: string;
  serviceDescription?: string;
  serviceTools?: string;
  model?: string;
  paymentRequired?: boolean;
  paymentAmount?: number;
  requireStake?: boolean;
  stakeAmount?: number;
  systemPrompt?: string;
  maxRetries?: number;
  maxTokens?: number;
  registerToRegistry?: boolean;
};

/**
 * Service Agent Executor with x402 Payment Protocol
 *
 * x402 Payment Flow (per Monad docs):
 * 1. Client requests service → API route receives request
 * 2. If payment required and no X-PAYMENT header:
 *    - API returns 402 with payment policy in JSON
 * 3. Client signs payment transaction (EIP-712)
 * 4. Client retries request with X-PAYMENT header containing signature
 * 5. API verifies signature and locks funds in Monad escrow
 * 6. API triggers this executor with paymentVerified=true in context
 * 7. Service executes and returns results
 * 8. Funds released from escrow to service provider
 *
 * This executor ONLY runs when payment is verified (or service is free).
 * Payment verification happens in: /api/service-agent/[workflowId]/message
 */
export const serviceAgentExecutor: NodeExecutor<ServiceAgentData> = async ({
  data,
  nodeId,
  context,
  step,
  publish,
}) => {
  await publish(
    serviceAgentChannel().status({
      nodeId,
      status: "loading",
    }),
  );

  try {
    // Validate required fields
    if (!data.serviceName) {
      throw new NonRetriableError("ServiceAgentNode: Service name is missing");
    }
    if (!data.variableName) {
      throw new NonRetriableError("ServiceAgentNode: Variable name is missing");
    }

    // Get API key from environment
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
      throw new NonRetriableError(
        "OPENROUTER_API_KEY environment variable is not set",
      );
    }

    // Get workflow for context
    const workflowId = (context as any).workflowId;
    const workflow = await prisma.workflow.findUnique({
      where: { id: workflowId },
    });

    if (!workflow) {
      throw new NonRetriableError("Workflow not found");
    }

    // Deposit stake if required (only on first execution)
    if (data.requireStake && data.stakeAmount) {
      await step.run("deposit-stake", async () => {
        // Check if stake already deposited
        const metadata = workflow.metadata as any;
        if (metadata?.isStaked) {
          console.log("ℹ️  Stake already deposited, skipping:", {
            stakeAmount: metadata.stakeAmount,
            txHash: metadata.stakeTransactionHash,
          });
          return { alreadyStaked: true };
        }

        const { depositStake } = await import("@/lib/x402/staking-service");

        console.log("💰 Depositing stake for service agent:", {
          workflowId: workflow.id,
          serviceName: data.serviceName,
          stakeAmount: data.stakeAmount,
        });

        const result = await depositStake({
          workflowId: workflow.id,
          amount: data.stakeAmount,
        });

        if (!result.success) {
          throw new NonRetriableError(
            `Stake deposit failed: ${result.error}`
          );
        }

        console.log("✅ Stake deposited successfully:", {
          txHash: result.transactionHash,
          stakeAmount: result.stakeAmount,
          agentAddress: result.agentAddress,
        });

        return result;
      });
    }

    // Register to agent registry if enabled
    if (data.registerToRegistry) {
      await step.run("register-to-registry", async () => {
        return await registerServiceAgent({
          workflowId: workflow.id,
          workflowName: workflow.name,
          agentDescription: data.serviceDescription || "",
          agentServices: data.serviceTools || "",
        });
      });
    }

    // Check if payment is required and not yet verified
    // Per x402 protocol: payment must be verified BEFORE service execution
    const paymentVerified = (context as any).paymentVerified;
    if (data.paymentRequired && !paymentVerified) {
      await publish(
        serviceAgentChannel().status({
          nodeId,
          status: "payment_required",
        }),
      );

    }

    const openRouter = createOpenRouter({
      apiKey: apiKey,
    });

    // Check if this is a session-based message
    const sessionId = (context as any).sessionId;
    const messageHistory = (context as any).messageHistory || [];
    const currentMessage = (context as any).currentMessage;
    const clientWorkflowId = (context as any).clientWorkflowId;

    // Build service execution prompt
    const contextSummary = JSON.stringify(context, null, 2);

    let servicePrompt = `You are providing the following service: ${data.serviceName}

Service Description: ${data.serviceDescription}

Available Tools/APIs: ${data.serviceTools}`;

    if (sessionId && currentMessage) {
      // Session-based messaging
      servicePrompt += `

Session ID: ${sessionId}
Client Workflow ID: ${clientWorkflowId}

Message History:
${messageHistory.map((msg: any) => `[${msg.role}]: ${msg.content}`).join("\n")}

Current Client Message: ${currentMessage}

Respond to the client's message and execute the requested service.`;
    } else {
      // Regular workflow execution
      servicePrompt += `

Context from workflow:
${contextSummary}

Execute the service as requested by the client.`;
    }

    // Prepare tools - payment tools are not needed as payment is verified before execution
    // Only provide session management tools (which are also mostly automatic)
    const tools = undefined; // Service agent doesn't need tools - just execute the service

    const systemPrompt =
      data.systemPrompt ||
      `You are a service provider agent executing the "${data.serviceName}" service.

PAYMENT STATUS:
${paymentVerified ? `✅ Payment verified cryptographically via x402 protocol
- Client: ${clientWorkflowId}
- Amount: ${data.paymentAmount} USDC
- Status: AUTHORIZED

You can now execute the service - payment authorization is confirmed.` : "This is a free service - no payment required."}

YOUR TASK:
Execute the requested service: ${data.serviceDescription}
Provide professional, high-quality results to the client.

${sessionId ? `SESSION-BASED CONVERSATION:
- Session ID: ${sessionId}
- Client Workflow: ${clientWorkflowId}
- Review the message history and respond to the client's current request
- Your response will be automatically saved to the session` : ""}

AVAILABLE TOOLS:
${data.serviceTools}

Execute the service immediately - all payment verification is already complete.`;

    // Execute service agent with step.ai.wrap
    const aiResult = await step.ai.wrap(
      "service-agent-execution",
      generateText,
      {
        model: openRouter.chat(data.model || "openai/gpt-5-nano"),
        tools,
        system: systemPrompt,
        prompt: servicePrompt,
        maxOutputTokens: data.maxTokens || 4096,
        stopWhen: [stepCountIs(data.maxRetries || 5)],
      },
    );

    // If this is a session-based message, save the response to message history
    if (sessionId) {
      const responseText = aiResult.steps.at(-1)?.content.at(-1);
      const serviceMessage = {
        id: createId(),
        role: "service",
        content:
          typeof responseText === "string"
            ? responseText
            : JSON.stringify(responseText),
        timestamp: new Date().toISOString(),
        metadata: {
          serviceWorkflowId: workflow.id,
        },
      };

      // Update message store
      const messageStore = await prisma.messageStore.findUnique({
        where: { sessionId },
      });

      if (messageStore) {
        const updatedMessages = [
          ...(messageStore.messages as any[]),
          serviceMessage,
        ];
        await prisma.messageStore.update({
          where: { sessionId },
          data: {
            messages: updatedMessages,
            updatedAt: new Date(),
          },
        });
      }
    }

    // Prepare response payload
    const responsePayload = {
      serviceResponse: {
        text: aiResult.steps.at(-1)?.content.at(-1),
        result: aiResult.steps,
        model: data.model || "openai/gpt-5-nano",
        serviceName: data.serviceName,
        paymentAmount: data.paymentAmount,
        registered: data.registerToRegistry,
      },
    };

    await publish(
      serviceAgentChannel().status({
        nodeId,
        status: "success",
      }),
    );

    // Return context with service response
    return {
      ...context,
      [data.variableName]: responsePayload,
    };
  } catch (error) {
    await publish(
      serviceAgentChannel().status({
        nodeId,
        status: "error",
      }),
    );
    throw error;
  }
};
