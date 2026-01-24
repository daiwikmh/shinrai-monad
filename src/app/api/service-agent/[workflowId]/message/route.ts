import { type NextRequest, NextResponse } from "next/server";
import {
  sendMessageToServiceAgent,
  getSessionMessageHistory,
} from "@/features/service-agent/lib/service-agent-service";

/**
 * Service Agent Messaging API
 *
 * Enables client agents to send messages to service agents with session management,
 * message history persistence, and x402 payment integration.
 */

interface MessageContext {
  params: {
    workflowId: string;
  };
}

/**
 * POST /api/service-agent/{workflowId}/message
 * Send a message to a service agent
 */
export async function POST(
  request: NextRequest,
  context: MessageContext
) {
  try {
    const { workflowId: serviceWorkflowId } = await context.params;
    const body = await request.json();
    const paymentHeader = request.headers.get("x-payment");

    const result = await sendMessageToServiceAgent({
      serviceWorkflowId,
      message: body.message,
      clientWorkflowId: body.clientWorkflowId,
      sessionId: body.sessionId,
      createNewSession: body.createNewSession,
      paymentSignature: paymentHeader || undefined,
    });

    // Handle 402 Payment Required
    if (result.status === 402) {
      return NextResponse.json(
        {
          success: result.success,
          error: result.error,
          sessionId: result.sessionId,
          extensions: result.extensions,
        },
        {
          status: 402,
          headers: {
            "WWW-Authenticate": 'x402 realm="service-payment", charset="UTF-8"',
          },
        }
      );
    }

    // Handle other errors
    if (!result.success) {
      return NextResponse.json(
        {
          success: result.success,
          error: result.error,
        },
        { status: result.status || 500 }
      );
    }

    // Success response
    return NextResponse.json({
      success: result.success,
      sessionId: result.sessionId,
      messageId: result.messageId,
      message: result.message,
      paymentStatus: result.paymentStatus,
      executionTriggered: result.executionTriggered,
    });
  } catch (error) {
    console.error("Service agent messaging error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to send message to service agent" },
      { status: 500 }
    );
  }
}

/**
 * GET /api/service-agent/{workflowId}/message?sessionId={sessionId}
 * Retrieve message history for a session
 */
export async function GET(
  request: NextRequest,
  context: MessageContext
) {
  try {
    await context.params; // Await params for Next.js 15
    const { searchParams } = new URL(request.url);
    const sessionId = searchParams.get("sessionId");

    if (!sessionId) {
      return NextResponse.json(
        { success: false, error: "sessionId is required" },
        { status: 400 }
      );
    }

    const result = await getSessionMessageHistory(sessionId);

    if (!result.success) {
      return NextResponse.json(
        {
          success: result.success,
          error: result.error,
        },
        { status: result.status || 500 }
      );
    }

    return NextResponse.json({
      success: result.success,
      sessionId: result.sessionId,
      session: result.session,
      messages: result.messages,
    });
  } catch (error) {
    console.error("Message history retrieval error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to retrieve message history" },
      { status: 500 }
    );
  }
}
