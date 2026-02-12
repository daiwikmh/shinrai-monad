import { sendWorkflowExecution } from "@/inngest/utils";
import { type NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";
import { STACKS_NETWORKS, type PaymentRequirementsV2 } from "@/lib/x402/stacks-payment";

/**
 * Service Agent API Endpoint
 *
 * This endpoint is called by Client Agents to invoke Service Agents via workflow ID.
 *
 * Communication Flow:
 * 1. Client Agent selects Service Agent from registry
 * 2. Client sends request to /api/service-agent/{workflowId}
 * 3. Backend extracts workflow ID from URL
 * 4. If service requires payment, return 402 Payment Required with x402-stacks V2 format
 * 5. If payment verified, trigger Inngest workflow execution
 * 6. Return service response or payment challenge
 */

interface ServiceAgentContext {
  params: {
    workflowId: string;
  };
}

export async function POST(
  request: NextRequest,
  context: ServiceAgentContext
) {
  try {
    const { workflowId } = await context.params;

    if (!workflowId) {
      return NextResponse.json(
        { success: false, error: "Workflow ID is required" },
        { status: 400 }
      );
    }

    // Fetch workflow to verify it exists and has a service agent
    const workflow = await prisma.workflow.findUnique({
      where: { id: workflowId },
      include: {
        nodes: true,
      },
    });

    if (!workflow) {
      return NextResponse.json(
        { success: false, error: "Service agent not found" },
        { status: 404 }
      );
    }

    // Check if this workflow has a SERVICE_AGENT_NODE
    const serviceAgentNode = workflow.nodes.find(
      (node) => node.type === "SERVICE_AGENT_NODE"
    );

    if (!serviceAgentNode) {
      return NextResponse.json(
        { success: false, error: "This workflow is not configured as a service agent" },
        { status: 400 }
      );
    }

    if (!serviceAgentNode.data) {
      return NextResponse.json(
        { success: false, error: "Service agent node has no configuration data" },
        { status: 500 }
      );
    }

    const serviceData = serviceAgentNode.data as any;

    // Validate required fields
    if (!serviceData.serviceName || typeof serviceData.serviceName !== 'string') {
      return NextResponse.json(
        {
          success: false,
          error: "Service agent configuration is incomplete. Missing or invalid serviceName.",
          debug: {
            hasData: !!serviceAgentNode.data,
            dataKeys: serviceAgentNode.data ? Object.keys(serviceAgentNode.data) : [],
          }
        },
        { status: 500 }
      );
    }

    // Check if payment is required
    if (serviceData.paymentRequired) {
      const paymentHeader = request.headers.get("payment-signature");

      if (!paymentHeader) {
        // Build x402-stacks V2 payment requirements
        const amountMicroSTX = BigInt(Math.floor((serviceData.paymentAmount || 0) * 1_000_000));

        const paymentRequirements: PaymentRequirementsV2 = {
          scheme: "exact",
          network: STACKS_NETWORKS.TESTNET,
          amount: amountMicroSTX.toString(),
          asset: "STX",
          payTo: workflow.address || "",
          maxTimeoutSeconds: 300,
          extra: {
            serviceName: serviceData.serviceName || "Service",
            description: serviceData.serviceDescription || "Service requires payment",
            workflowId: workflow.id,
          },
        };

        // Return x402-stacks V2 Payment Required challenge
        const paymentRequiredBody = {
          x402Version: 2,
          error: "Payment Required",
          resource: {
            url: `/api/service-agent/${workflowId}`,
            description: serviceData.serviceDescription || "Service requires payment",
          },
          accepts: [paymentRequirements],
        };

        // Base64 encode for header
        const paymentRequiredHeader = Buffer.from(
          JSON.stringify(paymentRequiredBody)
        ).toString("base64");

        return NextResponse.json(
          paymentRequiredBody,
          {
            status: 402,
            headers: {
              "payment-required": paymentRequiredHeader,
            },
          }
        );
      }

      // Payment header present - verification happens in service-agent-service
      console.log("Payment header received, proceeding with execution");
    }

    // Parse request body
    const body = await request.json();

    // Trigger workflow execution via Inngest
    const initialData = {
      workflowId,
      serviceRequest: body,
      paymentVerified: serviceData.paymentRequired ? true : false,
      clientAgent: {
        requestedAt: new Date().toISOString(),
        payload: body,
      },
    };

    await sendWorkflowExecution({
      workflowId,
      initialData,
    });

    return NextResponse.json(
      {
        success: true,
        message: "Service agent invoked successfully",
        workflowId,
        serviceName: serviceData.serviceName,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Service agent invocation error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to invoke service agent" },
      { status: 500 }
    );
  }
}

/**
 * GET endpoint to query service agent information
 */
export async function GET(
  request: NextRequest,
  context: ServiceAgentContext
) {
  try {
    const { workflowId } = await context.params;

    if (!workflowId) {
      return NextResponse.json(
        { success: false, error: "Workflow ID is required" },
        { status: 400 }
      );
    }

    // Check if service is registered in the agent registry
    const registryEntry = await prisma.agentRegistry.findUnique({
      where: { workflowId },
    });

    if (!registryEntry) {
      return NextResponse.json(
        { success: false, error: "Service agent not found in registry" },
        { status: 404 }
      );
    }

    // Fetch workflow details
    const workflow = await prisma.workflow.findUnique({
      where: { id: workflowId },
      include: {
        nodes: {
          where: { type: "SERVICE_AGENT_NODE" },
        },
      },
    });

    if (!workflow || workflow.nodes.length === 0) {
      return NextResponse.json(
        { success: false, error: "Service agent configuration not found" },
        { status: 404 }
      );
    }

    const node = workflow.nodes[0];
    const serviceData = (node?.data as any) || {};

    return NextResponse.json({
      success: true,
      service: {
        workflowId: workflow.id,
        name: registryEntry.workflowname,
        description: registryEntry.agentDescription,
        services: registryEntry.agentServices,
        paymentRequired: serviceData.paymentRequired || false,
        paymentAmount: serviceData.paymentAmount || 0,
        currency: "STX",
        endpoint: `/api/service-agent/${workflowId}`,
      },
    });
  } catch (error) {
    console.error("Service agent query error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to query service agent" },
      { status: 500 }
    );
  }
}
