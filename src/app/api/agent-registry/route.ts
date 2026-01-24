import { type NextRequest, NextResponse } from "next/server";
import prisma from "@/lib/db";

/**
 * Agent Registry API
 *
 * Provides discovery and query capabilities for registered service agents.
 * Client agents use this endpoint to find available services.
 */

/**
 * GET /api/agent-registry
 * Query available service agents with optional filters
 */
export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);

    // Optional filters
    const minimumStake = searchParams.get("minimumStake");
    const serviceType = searchParams.get("serviceType");
    const search = searchParams.get("search");

    // Fetch all registered agents
    let agents = await prisma.agentRegistry.findMany({
      orderBy: {
        id: 'desc',
      },
    });

    // Apply search filter
    if (search) {
      agents = agents.filter(
        (agent) =>
          agent.workflowname.toLowerCase().includes(search.toLowerCase()) ||
          agent.agentDescription.toLowerCase().includes(search.toLowerCase()) ||
          agent.agentServices.toLowerCase().includes(search.toLowerCase())
      );
    }

    // TODO: Implement filtering by stake from Monad contract
    // For now, return all agents
    // if (minimumStake) {
    //   const stake = parseFloat(minimumStake);
    //   agents = agents.filter(agent => agent.stake >= stake);
    // }

    // Enrich with workflow details
    const enrichedAgents = await Promise.all(
      agents.map(async (agent) => {
        const workflow = await prisma.workflow.findUnique({
          where: { id: agent.workflowId },
          include: {
            nodes: {
              where: { type: "SERVICE_AGENT_NODE" },
            },
          },
        });

        if (!workflow || workflow.nodes.length === 0) {
          return null;
        }

        const serviceData = workflow.nodes[0].data as any;

        return {
          workflowId: agent.workflowId,
          name: agent.workflowname,
          description: agent.agentDescription,
          services: agent.agentServices.split(',').map((s: string) => s.trim()),
          paymentRequired: serviceData.paymentRequired || false,
          paymentAmount: serviceData.paymentAmount || 0,
          currency: "USDC",
          endpoint: `/api/service-agent/${agent.workflowId}`,
          // TODO: Add stake information from Monad contract
          stake: 0,
          slashingBond: 0,
        };
      })
    );

    // Filter out null entries (workflows without service agent nodes)
    const validAgents = enrichedAgents.filter((agent) => agent !== null);

    return NextResponse.json({
      success: true,
      count: validAgents.length,
      agents: validAgents,
    });
  } catch (error) {
    console.error("Agent registry query error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to query agent registry" },
      { status: 500 }
    );
  }
}

/**
 * POST /api/agent-registry
 * Register a new service agent (called by service agent workflows)
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { workflowId, workflowName, agentDescription, agentServices } = body;

    if (!workflowId || !workflowName || !agentDescription || !agentServices) {
      return NextResponse.json(
        {
          success: false,
          error: "Missing required fields: workflowId, workflowName, agentDescription, agentServices",
        },
        { status: 400 }
      );
    }

    // Verify workflow exists and has a SERVICE_AGENT_NODE
    const workflow = await prisma.workflow.findUnique({
      where: { id: workflowId },
      include: {
        nodes: true,
      },
    });

    if (!workflow) {
      return NextResponse.json(
        { success: false, error: "Workflow not found" },
        { status: 404 }
      );
    }

    const hasServiceAgent = workflow.nodes.some(
      (node) => node.type === "SERVICE_AGENT_NODE"
    );

    if (!hasServiceAgent) {
      return NextResponse.json(
        { success: false, error: "Workflow does not contain a SERVICE_AGENT_NODE" },
        { status: 400 }
      );
    }

    // Upsert to registry
    const registryEntry = await prisma.agentRegistry.upsert({
      where: { workflowId },
      update: {
        workflowname: workflowName,
        agentDescription,
        agentServices,
      },
      create: {
        workflowId,
        workflowname: workflowName,
        agentDescription,
        agentServices,
      },
    });

    return NextResponse.json(
      {
        success: true,
        message: "Service agent registered successfully",
        registry: registryEntry,
      },
      { status: 200 }
    );
  } catch (error) {
    console.error("Agent registration error:", error);
    return NextResponse.json(
      { success: false, error: "Failed to register service agent" },
      { status: 500 }
    );
  }
}
