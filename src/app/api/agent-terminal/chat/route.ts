import { NextRequest, NextResponse } from "next/server";
import { createOpenRouter } from "@openrouter/ai-sdk-provider";
import { generateText, stepCountIs } from "ai";
import { allClientAgentTools } from "@/features/executions/components/client-agent/tools";
import prisma from "@/lib/db";
import { authClient } from "@/lib/auth-client";

type ChatRequest = {
  message: string;
  sessionId?: string;
  confirmPayment?: boolean;
  policy?: {
    serviceName: string;
    amount: number;
    currency: string;
    chain: string;
    paymentAddress: string;
    workflowId: string;
  };
};

export async function POST(request: NextRequest) {
  try {
    // Auth check
  

    const body: ChatRequest = await request.json();
    const { message, sessionId, confirmPayment, policy } = body;

    if (!message) {
      return NextResponse.json(
        { success: false, error: "Message is required" },
        { status: 400 }
      );
    }

    // Get or create terminal session
    let terminalSession = sessionId
      ? await prisma.sessionStore.findUnique({
          where: { id: sessionId },
        })
      : null;

    if (!terminalSession) {
      terminalSession = await prisma.sessionStore.create({
  data: {
    sessionId: crypto.randomUUID(), // or any unique session key
    chatId: "agent-terminal",        // or actual chatId
    clientWorkflowId: "agent-terminal",
    serviceWorkflowId: "agent-terminal",
    paymentStatus: "pending",
  },
      });

    }

    // Get message history
    const messageStore = await prisma.messageStore.findUnique({
      where: { sessionId: terminalSession.id },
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

    // Build conversation context
    const conversationContext = messageHistory
      .slice(-10) // Keep last 10 messages
      .map((msg: any) => `${msg.role}: ${msg.content}`)
      .join("\n\n");

    // System prompt for the terminal agent
    const systemPrompt = `You are an ACTION-FIRST client agent in the Shinrai Agent Terminal.

CORE RULES - NO EXCEPTIONS:
1. When user wants to use a service: IMMEDIATELY call sendMessage with workflowId and the user's request
2. When user asks for services: ONLY call listRegistry ONCE, then use that data
3. NEVER ask "what would you like to do?" - just DO IT
4. NEVER call the same tool twice in one conversation turn
5. If you already have the workflowId, call sendMessage RIGHT NOW

TOOL USAGE PATTERN:
User: "use service X to do Y"
→ You: Call sendMessage(workflowId: "cmkXXX", message: "do Y")
→ NOT: "What would you like me to ask the service?"

User: "analyze my data"
→ You: Call listRegistry, find analysis service, IMMEDIATELY call sendMessage
→ NOT: "I found a service, what do you want?"

CRITICAL:
- Use workflowId from registry, NOT service name
- If payment required (402), explain cost and show payment dialog
- Don't make excuses - just execute
- Be direct and efficient

Current session: ${terminalSession.id}
Client workflow: ${terminalSession.clientWorkflowId}`;

    // Handle payment confirmation
    if (confirmPayment && policy) {
      console.log("Payment confirmation received with policy:", JSON.stringify(policy, null, 2));

      // Validate policy has all required fields
      if (!policy.workflowId || !policy.sessionId) {
        return NextResponse.json({
          success: false,
          error: `Invalid payment policy: missing ${!policy.workflowId ? 'workflowId' : 'sessionId'}. Policy: ${JSON.stringify(policy)}`,
        }, { status: 400 });
      }

      // Directly execute the payment tool instead of asking AI
      const confirmAndPayTool = allClientAgentTools.confirmAndPay;

      console.log("Executing payment with policy:", JSON.stringify(policy, null, 2));

      const paymentResult = await confirmAndPayTool.execute({
        sessionId: policy.sessionId,
        serviceWorkflowId: policy.workflowId,
        message: message,
        clientWorkflowId: terminalSession.clientWorkflowId || "agent-terminal",
        policy: {
          serviceName: policy.serviceName,
          amount: policy.amount,
          currency: policy.currency,
          paymentAddress: policy.paymentAddress,
        },
        userApproved: true,
      });

      console.log("Payment result:", paymentResult);

      // Generate AI response about the payment result
      const aiResult = await generateText({
        model: openRouter.chat("deepseek/deepseek-chat-v3.1"),
        system: systemPrompt,
        prompt: `Payment has been processed. Here are the details:
- Service: ${policy.serviceName}
- Amount: ${policy.amount} ${policy.currency}
- Status: ${paymentResult.success ? "Success" : "Failed"}
- Result: ${JSON.stringify(paymentResult)}

Provide a natural, conversational response to the user explaining that the payment was ${paymentResult.success ? "successful and the service is now executing" : "unsuccessful"}.`,
        maxOutputTokens: 4096,
      });

      const responseText = aiResult.steps.at(-1)?.content.at(-1);
      const toolCalls = [{
        id: Date.now().toString(),
        name: "confirmAndPay",
        args: {
          sessionId: policy.sessionId,
          serviceWorkflowId: policy.workflowId,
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
        where: { sessionId: terminalSession.id },
        create: {
          sessionId: terminalSession.id,
          messages: messageHistory,
        },
        update: {
          messages: messageHistory,
        },
      });

      return NextResponse.json({
        success: true,
        messageId: Date.now().toString(),
        sessionId: terminalSession.id,
        response: typeof responseText === "string" ? responseText : JSON.stringify(responseText),
        toolCalls,
      });
    }

    // Regular message processing
    const aiResult = await generateText({
      model: openRouter.chat("deepseek/deepseek-chat-v3.1"),
      tools: allClientAgentTools,
      system: systemPrompt,
      prompt: conversationContext
        ? `Previous conversation:\n${conversationContext}\n\nUser's latest message: ${message}\n\nRemember: Call the appropriate tool to handle this request. Do not try to answer without using tools.`
        : `User's message: ${message}\n\nCall the appropriate tool to handle this request.`,
      maxOutputTokens: 2048,
      stopWhen: [stepCountIs(10)],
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
        where: { sessionId: terminalSession.id },
        create: {
          sessionId: terminalSession.id,
          messages: messageHistory,
        },
        update: {
          messages: messageHistory,
        },
      });

      console.log("Payment required - full tool result:", JSON.stringify(paymentRequiredTool.result, null, 2));

      const policy = paymentRequiredTool.result.policy;

      // Validate that policy has all required fields
      if (!policy || !policy.serviceName || !policy.amount || !policy.workflowId || !policy.sessionId) {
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
      where: { sessionId: terminalSession.id },
      create: {
        sessionId: terminalSession.id,
        messages: messageHistory,
      },
      update: {
        messages: messageHistory,
      },
    });

    return NextResponse.json({
      success: true,
      messageId: Date.now().toString(),
      sessionId: terminalSession.id,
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
