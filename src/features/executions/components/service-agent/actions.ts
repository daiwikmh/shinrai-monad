"use server";

import { getSubscriptionToken, type Realtime } from "@inngest/realtime";
import { serviceAgentChannel } from "@/inngest/channels/service-agent";
import { inngest } from "@/inngest/client";

export type ServiceAgentToken = Realtime.Token<
  typeof serviceAgentChannel,
  ["status"]
>;

export async function fetchServiceAgentRealtimeToken(): Promise<ServiceAgentToken> {
  const token = await getSubscriptionToken(inngest,{
    channel: serviceAgentChannel(),
    topics: ["status"],
  });

  return token;
}

/**
 * Register this service agent to the global registry
 * Makes it discoverable by client agents
 */
export async function registerServiceAgent(params: {
  workflowId: string;
  workflowName: string;
  agentDescription: string;
  agentServices: string;
}) {
  "use server";

  const prisma = (await import("@/lib/db")).default;

  return await prisma.agentRegistry.upsert({
    where: {
      workflowId: params.workflowId,
    },
    update: {
      workflowname: params.workflowName,
      agentDescription: params.agentDescription,
      agentServices: params.agentServices,
    },
    create: {
      workflowId: params.workflowId,
      workflowname: params.workflowName,
      agentDescription: params.agentDescription,
      agentServices: params.agentServices,
    },
  });
}

/**
 * Query available service agents from the registry
 */
export async function queryServiceAgents(filters?: {
  minimumStake?: number;
  serviceType?: string;
}) {
  "use server";

  const prisma = (await import("@/lib/db")).default;

  // For now, return all registered agents
  // TODO: Add filtering by stake and service type from Monad contract
  return await prisma.agentRegistry.findMany({
    orderBy: {
      id: 'desc',
    },
  });
}

/**
 * Deposit stake for a service agent
 * Registers the agent on-chain with the AgentStaking contract
 */
export async function depositServiceAgentStake(params: {
  workflowId: string;
  stakeAmount: number;
}) {
  "use server";

  const { depositStake } = await import("@/lib/x402/staking-service");

  try {
    const result = await depositStake({
      workflowId: params.workflowId,
      amount: params.stakeAmount,
    });

    return result;
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Failed to deposit stake",
      stakeAmount: params.stakeAmount,
      agentAddress: "unknown",
    };
  }
}

/**
 * Check stake status for a service agent
 */
export async function checkServiceAgentStake(params: {
  agentAddress: string;
}) {
  "use server";

  const { checkStakeStatus } = await import("@/lib/x402/staking-service");

  try {
    return await checkStakeStatus(params.agentAddress);
  } catch (error) {
    return {
      hasMinimumStake: false,
      stakeAmount: 0,
      lockedInEscrow: 0,
      availableStake: 0,
      isActive: false,
    };
  }
}
