import { channel, topic } from "@inngest/realtime";

export const SERVICE_AGENT_CHANNEL_NAME = "service-agent-execution"
export const serviceAgentChannel = channel(SERVICE_AGENT_CHANNEL_NAME).addTopic(
  topic("status").type<{
    nodeId: string;
    status: "loading" | "success" | "error" | "payment_required" | "payment_verified";
  }>(),
);
