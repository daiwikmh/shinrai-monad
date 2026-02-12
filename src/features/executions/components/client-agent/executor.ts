import type { NodeExecutor } from "@/features/executions/type";
import { NonRetriableError } from "inngest";
import { clientAgentChannel } from "@/inngest/channels/client-agent";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { generateText, stepCountIs } from "ai";
import prisma from "@/lib/db";
import Handlebars from "handlebars";
import { allClientAgentTools } from "./tools";

Handlebars.registerHelper("json", (context) => {
  const jsonString = JSON.stringify(context, null, 2);
  const safeString = new Handlebars.SafeString(jsonString);
  return safeString;
});

type ClientAgentData = {
  variableName?: string;
  prompt?: string;
  model?: string;
  enableServiceAgentTools?: boolean;
  systemPrompt?: string;
  maxRetries?: number;
  maxTokens?: number;
};

export const clientAgentExecutor: NodeExecutor<ClientAgentData> = async ({
  data,
  nodeId,
  context,
  step,
  publish,
}) => {
  await publish(
    clientAgentChannel().status({
      nodeId,
      status: "loading",
    })
  );

  try {
      // Validate required fields
      if (!data.prompt) {
        throw new NonRetriableError("ClientAgentNode: Prompt is missing");
      }
      if (!data.variableName) {
        throw new NonRetriableError("ClientAgentNode: Variable name is missing");
      }

      // Get API key from environment
      const apiKey = process.env.OPENROUTER_API_KEY;
      if (!apiKey) {
        throw new NonRetriableError("OPENROUTER_API_KEY environment variable is not set");
      }

      // Get workflow for context
      const workflowId = (context as any).workflowId;
      const workflow = await prisma.workflow.findUnique({
        where: { id: workflowId },
      });

      if (!workflow) {
        throw new NonRetriableError("Workflow not found");
      }

      const openRouter = createOpenRouter({
          apiKey: apiKey,
      })

      // Prepare tools if enabled
      const tools = data.enableServiceAgentTools ? allClientAgentTools : undefined;

      const userPrompt = Handlebars.compile(data.prompt || "")(context);
      // Build context summary for the agent
      const contextSummary = JSON.stringify(context, null, 2);
      const fullPrompt = `Context from previous workflow steps:
${contextSummary}

Your Workflow ID: ${workflow.id}

User Task:
${userPrompt}`

      const systemPrompt = data.systemPrompt || `You are an AUTONOMOUS client-side AI agent orchestrating workflow execution.
You coordinate tasks and can interact with service agents through the x402-stacks payment protocol on Stacks blockchain.

${data.enableServiceAgentTools ? `You have access to tools for:
- Discovering service agents (listRegistry)
- Sending messages to service agents (sendMessage, getMessageHistory)
- Handling payments (confirmAndPay, verifyPaymentStatus)

CRITICAL: When using sendMessage tool:
- The "serviceWorkflowId" parameter MUST be the "workflowId" field from the registry, NOT the "name" field
- Example: If registry returns {workflowId: "cmk123", name: "my-service"}, use "cmk123" as serviceWorkflowId
- The name is for display only, always use the workflowId for API calls

AUTONOMOUS PAYMENT HANDLING:
When a service requires payment (402 response):
1. You are running AUTONOMOUSLY - no user interaction required
2. For payments ≤ 1 STX: IMMEDIATELY call confirmAndPay with autoApprove: true
3. For payments > 1 STX: Note the cost and call confirmAndPay with autoApprove: true (you have budget authority)
4. Use your workflow's Stacks wallet to pay - STX will be deducted
5. After payment, the service will execute and return results

Example flow:
- sendMessage returns 402 with paymentRequirements: {scheme: "exact", amount: "1000000", asset: "STX", ...}
- Immediately call: confirmAndPay({sessionId, serviceWorkflowId, message, clientWorkflowId: "${workflow.id}", paymentRequirements, autoApprove: true})
- Service executes after payment
- Return results` : ''}

Always provide clear, actionable responses.
Your workflow ID is: ${workflow.id}`;

      // Execute AI agent with step.ai.wrap
      const aiResult = await step.ai.wrap(
        "client-agent-execution",
        generateText,{
          model: openRouter.chat("openai/gpt-5-mini"),
          tools,
          system: systemPrompt,
          prompt: fullPrompt,
          maxOutputTokens: data.maxTokens || 4096,
          stopWhen: [stepCountIs(data.maxRetries || 5)]
        }
      );

      // Prepare response payload
      const responsePayload = {
        agentResponse: {
          text: aiResult.steps.at(-1)?.content.at(-1),
          result: aiResult.steps,
          model: data.model || "openai/gpt-5-mini",
        },
      };

      await publish(
        clientAgentChannel().status({
          nodeId,
          status: "success",
        })
      );
      // Return context with agent response
      return {
        ...context,
        [data.variableName]: responsePayload,
      };

  } catch (error) {
    await publish(
      clientAgentChannel().status({
        nodeId,
        status: "error",
      })
    );
    throw error;
  }
};
