"use server";

import { getSubscriptionToken, type Realtime } from "@inngest/realtime";
import { clientAgentChannel } from "@/inngest/channels/client-agent";
import { inngest } from "@/inngest/client";

export type ClientAgentToken = Realtime.Token<
  typeof clientAgentChannel,
  ["status"]
>;

export async function fetchClientAgentRealtimeToken(): Promise<ClientAgentToken> {
  const token = await getSubscriptionToken(inngest,{
    channel: clientAgentChannel(),
    topics: ["status"],
  });

  return token;
}
