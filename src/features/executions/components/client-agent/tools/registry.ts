/**
 * Agent Registry Tool
 * Allows AI to discover and list available service agents from the registry
 */

import { tool } from "ai";
import { z } from "zod";
import prisma from "@/lib/db";

export const listRegistryTool = tool({
  description: `List available service agents from the global registry.
  Returns agents with their capabilities, pricing, and endpoint information.
  Use this to discover services before sending messages.`,
  inputSchema: z.object({
    search: z.string().optional().describe("Search term to filter services by name, description, or capabilities"),
    minimumStake: z.number().optional().describe("Minimum stake required (in USDC)"),
  }),
  execute: async ({ search, minimumStake }) => {
    try {
      // Query agent registry from database
      const agents = await prisma.agentRegistry.findMany({
        where: search ? {
          OR: [
            { workflowname: { contains: search, mode: "insensitive" } },
            { agentDescription: { contains: search, mode: "insensitive" } },
            { agentServices: { contains: search, mode: "insensitive" } },
          ],
        } : undefined,
      });

      // Get workflow details for each agent
      const agentDetails = await Promise.all(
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

          const serviceNode = workflow.nodes[0];
          const serviceData = serviceNode.data as any;

          return {
            workflowId: agent.workflowId,
            name: agent.workflowname,
            description: agent.agentDescription,
            services: agent.agentServices?.split(",").map((s: string) => s.trim()) || [],
            paymentRequired: serviceData?.paymentRequired || false,
            paymentAmount: serviceData?.paymentAmount || 0,
            currency: "USDC",
            endpoint: `/api/service-agent/${agent.workflowId}`,
            stake: 0, // TODO: Query from Monad contract
            slashingBond: 0, // TODO: Query from Monad contract
          };
        })
      );

      // Filter out nulls and apply stake filter
      const validAgents = agentDetails.filter((agent) => {
        if (!agent) return false;
        if (minimumStake && agent.stake < minimumStake) return false;
        return true;
      });

      return {
        success: true,
        count: validAgents.length,
        agents: validAgents,
      };
    } catch (error) {
      return {
        success: false,
        error: error instanceof Error ? error.message : "Failed to fetch registry",
      };
    }
  },
});
