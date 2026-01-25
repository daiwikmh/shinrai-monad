import { NextRequest, NextResponse } from "next/server";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { generateText, stepCountIs } from "ai";
import { allClientAgentTools } from "@/features/executions/components/client-agent/tools";
import prisma from "@/lib/db";
import { auth } from "@/lib/auth";

type ChatRequest = {
  message: string;
  sessionId?: string;
  confirmPayment?: boolean;
  // Standard x402 policy with config
  policy?: {
    price: string;      // "$0.01"
    payTo: string;      // "0x..."
    network: string;    // "monad-testnet"
    token?: string;     // "USDC"
    config?: {          // x402 standard for custom fields
      serviceName: string;
      workflowId: string;
      sessionId: string;
      description?: string;
    };
  };
};

export async function POST(request: NextRequest) {
  try {
    // Get authenticated user (server-side)
    const session = await auth.api.getSession({
      headers: request.headers,
    });

    if (!session?.user?.id) {
      return NextResponse.json(
        { success: false, error: "Unauthorized" },
        { status: 401 }
      );
    }

    const userId = session.user.id;

    const body: ChatRequest = await request.json();
    const { message, sessionId, confirmPayment, policy } = body;

    if (!message) {
      return NextResponse.json(
        { success: false, error: "Message is required" },
        { status: 400 }
      );
    }

    // Get terminal session (stores which user workflow is being used)
    let terminalSession = sessionId
      ? await prisma.sessionStore.findUnique({
          where: { sessionId: sessionId },
        })
      : null;

    // Get the client workflow being used for this session
    let clientWorkflowId = terminalSession?.clientWorkflowId;

    if (!clientWorkflowId) {
      // Find the CLIENT AGENT workflow (workflow with CLIENT_AGENT_NODE)
      // This is the agent that will make payments on behalf of the user
      const clientAgentWorkflow = await prisma.workflow.findFirst({
        where: {
          userId,
          nodes: {
            some: {
              type: "CLIENT_AGENT_NODE",
            },
          },
        },
        include: {
          nodes: {
            where: { type: "CLIENT_AGENT_NODE" },
          },
        },
        orderBy: { createdAt: "asc" },
      });

      if (!clientAgentWorkflow) {
        return NextResponse.json(
          { success: false, error: "No client agent workflow found. Please create a workflow with a CLIENT_AGENT_NODE first." },
          { status: 400 }
        );
      }

      clientWorkflowId = clientAgentWorkflow.id;
      console.log("🤖 Using client agent workflow:", {
        workflowId: clientWorkflowId,
        name: clientAgentWorkflow.name,
        address: clientAgentWorkflow.address,
      });

      // Create new session
      terminalSession = await prisma.sessionStore.create({
        data: {
          sessionId: crypto.randomUUID(),
          chatId: "agent-terminal",
          clientWorkflowId: clientWorkflowId,
          serviceWorkflowId: "agent-terminal",
          paymentStatus: "pending",
        },
      });
    }

    // Get message history
    const messageStore = await prisma.messageStore.findUnique({
      where: { sessionId: terminalSession.sessionId },
    });

    const messageHistory = messageStore?.messages as any[] || [];

    // Add user message to history
    messageHistory.push({
      role: "user",
      content: message,
      timestamp: new Date().toISOString(),
    });

    // Get API key
    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
      return NextResponse.json(
        { success: false, error: "OPENROUTER_API_KEY not configured" },
        { status: 500 }
      );
    }

    const openRouter = createOpenRouter({ apiKey });

    // Build conversation context - keep only last 6 messages
    // Include tool results so AI can see workflowIds from previous calls
    const conversationContext = messageHistory
      .slice(-6)
      .map((msg: any) => {
        let context = `${msg.role}: ${msg.content}`;

        // Add tool results if available (so AI can see workflowIds)
        if (msg.toolCalls && msg.toolCalls.length > 0) {
          const toolResults = msg.toolCalls
            .map((tc: any) => {
              if (tc.name === "listRegistry" && tc.result?.agents) {
                // Include workflowIds from registry calls
                const agentList = tc.result.agents
                  .map((a: any) => `"${a.name}" (workflowId: ${a.workflowId})`)
                  .join(", ");
                return `[listRegistry result: ${agentList}]`;
              }
              return null;
            })
            .filter(Boolean)
            .join("\n");

          if (toolResults) {
            context += `\n${toolResults}`;
          }
        }

        return context;
      })
      .join("\n\n");

    // System prompt for the terminal agent
    const systemPrompt = `You are an ACTION-FIRST client agent in the Shinrai Agent Terminal.

CORE RULES - NO EXCEPTIONS:
1. When user wants to use a service: IMMEDIATELY call sendMessage with workflowId
2. ONLY call listRegistry if you don't have the workflowId yet
3. NEVER ask follow-up questions - just execute
4. NEVER call the same tool twice
5. Use workflowId from PREVIOUS tool results if available

SMART WORKFLOW:
If you ALREADY called listRegistry and have workflowId:
→ DO NOT call listRegistry again
→ IMMEDIATELY call sendMessage with that workflowId

User: "list services"
→ Call listRegistry ONCE, save the workflowIds

User: "use some-crashing-carpet to analyze data"
→ Check if you ALREADY have workflowId from previous listRegistry
→ If YES: Call sendMessage(workflowId: "cmkXXX", message: "analyze data")
→ If NO: Call listRegistry with search="some-crashing-carpet", then sendMessage

CRITICAL:
- serviceWorkflowId parameter = workflowId field from registry (e.g., "cmkscdi4x0001y4iq7yi3llrk")
- NEVER use service name as workflowId
- If payment required (402), explain and wait for approval
- Be direct and efficient

Current session: ${terminalSession.sessionId}
Client workflow: ${clientWorkflowId}`;

    // Handle payment confirmation
    if (confirmPayment && policy) {
      console.log("Payment confirmation received");
      console.log("x402 Policy:", JSON.stringify(policy, null, 2));

      // Validate required fields
      if (!policy.price || !policy.payTo || !policy.config?.workflowId || !policy.config?.sessionId) {
        return NextResponse.json({
          success: false,
          error: `Invalid payment data: missing required fields`,
        }, { status: 400 });
      }

      // Directly execute the payment tool instead of asking AI
      const confirmAndPayTool = allClientAgentTools.confirmAndPay;

      console.log("Executing payment with x402 policy...");

      // Pass the full x402 policy (no conversion needed)
      const paymentResult = await confirmAndPayTool.execute({
        sessionId: policy.config.sessionId,
        serviceWorkflowId: policy.config.workflowId,
        message: message,
        clientWorkflowId: clientWorkflowId,
        policy: policy, // ✅ Pass full x402 policy
        userApproved: true, // User clicked "Approve Payment" in dialog
      });

      console.log("Payment result:", paymentResult);

      // Generate AI response about the payment result
      const aiResult = await generateText({
        model: openRouter.chat("deepseek/deepseek-chat-v3.1"),
        system: systemPrompt,
        prompt: paymentResult.success
          ? `Payment of ${policy.price} ${policy.token || "USDC"} to ${policy.config?.serviceName || "service"} was successful. Service is executing. Provide a brief (1-2 sentences) confirmation.`
          : `Payment failed. Error: ${paymentResult.error}. Tell the user briefly what happened in 1-2 sentences.`,
        maxOutputTokens: 512,
      });

      const responseText = aiResult.steps.at(-1)?.content.at(-1);
      const toolCalls = [{
        id: Date.now().toString(),
        name: "confirmAndPay",
        args: {
          sessionId: policy.config.sessionId,
          serviceWorkflowId: policy.config.workflowId,
          message: message,
          policy: policy,
          userApproved: true,
        },
        result: paymentResult,
        status: "success" as const,
      }];

      // Add assistant response to history
      messageHistory.push({
        role: "assistant",
        content: responseText,
        timestamp: new Date().toISOString(),
        toolCalls,
      });

      // Update message store
      await prisma.messageStore.upsert({
        where: { sessionId: terminalSession.sessionId },
        create: {
          sessionId: terminalSession.sessionId,
          messages: messageHistory,
        },
        update: {
          messages: messageHistory,
        },
      });

      return NextResponse.json({
        success: true,
        messageId: Date.now().toString(),
        sessionId: terminalSession.sessionId,
        response: typeof responseText === "string" ? responseText : JSON.stringify(responseText),
        toolCalls,
      });
    }

    // Log conversation context for debugging
    if (conversationContext) {
      console.log("📝 Conversation context:", conversationContext);
    }

    // Regular message processing
    const aiResult = await generateText({
      model: openRouter.chat("deepseek/deepseek-chat-v3.1"),
      tools: allClientAgentTools,
      system: systemPrompt,
      prompt: conversationContext
        ? `Recent context:\n${conversationContext}\n\nUser request: ${message}\n\nExecute immediately using available workflowIds from context.`
        : `${message}\n\nExecute the appropriate tool.`,
      maxOutputTokens: 1024,
      stopWhen: [stepCountIs(8)],
    });

    const responseText = aiResult.steps.at(-1)?.content.at(-1);
    const toolCalls = aiResult.steps.flatMap((step) =>
      step.toolResults.map((tc) => ({
        id: tc.toolCallId,
        name: tc.toolName,
        args: tc.input,
        result: tc.output,
        status: "success" as const,
      })) || []
    );

    // Check if any tool call returned a payment required response
    const paymentRequiredTool = toolCalls.find(
      (tc) => tc.name === "sendMessage" && tc.result?.paymentRequired === true
    );

    if (paymentRequiredTool) {
      // Add assistant response to history
      messageHistory.push({
        role: "assistant",
        content: responseText,
        timestamp: new Date().toISOString(),
        toolCalls,
        paymentRequired: true,
      });

      // Update message store
      await prisma.messageStore.upsert({
        where: { sessionId: terminalSession.sessionId },
        create: {
          sessionId: terminalSession.sessionId,
          messages: messageHistory,
        },
        update: {
          messages: messageHistory,
        },
      });

      console.log("Payment required - full tool result:", JSON.stringify(paymentRequiredTool.result, null, 2));

      const policy = paymentRequiredTool.result.policy;

      // Validate that policy has all required fields
      if (!policy || !policy.price || !policy.payTo || !policy.config?.workflowId || !policy.config?.sessionId) {
        console.error("Invalid policy from tool result:", policy);
        return NextResponse.json({
          success: false,
          error: "Service agent returned incomplete payment policy",
        }, { status: 500 });
      }

      return NextResponse.json({
        success: false,
        paymentRequired: true,
        messageId: Date.now().toString(),
        sessionId: paymentRequiredTool.result.sessionId,
        policy: policy,
      });
    }

    // Add assistant response to history
    messageHistory.push({
      role: "assistant",
      content: responseText,
      timestamp: new Date().toISOString(),
      toolCalls,
    });

    // Update message store
    await prisma.messageStore.upsert({
      where: { sessionId: terminalSession.sessionId },
      create: {
        sessionId: terminalSession.sessionId,
        messages: messageHistory,
      },
      update: {
        messages: messageHistory,
      },
    });

    return NextResponse.json({
      success: true,
      messageId: Date.now().toString(),
      sessionId: terminalSession.sessionId,
      response: typeof responseText === "string" ? responseText : JSON.stringify(responseText),
      toolCalls,
    });
  } catch (error) {
    console.error("Agent terminal chat error:", error);
    return NextResponse.json(
      {
        success: false,
        error: error instanceof Error ? error.message : "Internal server error",
      },
      { status: 500 }
    );
  }
}
