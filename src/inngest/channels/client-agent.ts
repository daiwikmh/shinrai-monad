import { channel, topic } from "@inngest/realtime";

export const CLIENT_AGENT_CHANNEL_NAME = "client-agent-execution"
export const clientAgentChannel = channel(CLIENT_AGENT_CHANNEL_NAME).addTopic(
  topic("status").type<{
    nodeId: string;
    status: "loading" | "success" | "error";
  }>(),
);
