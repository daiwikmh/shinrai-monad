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
  serviceType?: string;
}) {
  "use server";

  const prisma = (await import("@/lib/db")).default;

  return await prisma.agentRegistry.findMany({
    orderBy: {
      id: 'desc',
    },
  });
}
