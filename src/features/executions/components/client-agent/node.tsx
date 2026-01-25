"use client";

import { type Node, type NodeProps, useReactFlow } from "@xyflow/react";
import { memo, useState } from "react";
import { BaseExecutionNode } from "@/features/executions/components/base-execution-node";
import { ClientAgentDialog, ClientAgentFormValues } from "./dialog";
import { useNodeStatus } from "../../hooks/use-node-status";
import { fetchClientAgentRealtimeToken } from "./actions";
import { CLIENT_AGENT_CHANNEL_NAME } from "@/inngest/channels/client-agent";

type ClientAgentNodeData = {
  variableName?: string;
  prompt?: string;
  model?: string;
  enableServiceAgentTools?: boolean;
  maxRetries?: number;
  maxTokens?: number;
  systemPrompt?: string | undefined;
};

type ClientAgentNodeType = Node<ClientAgentNodeData>;

export const ClientAgentNode = memo((props: NodeProps<ClientAgentNodeType>) => {
  const [dialogOpen, setDialogOpen] = useState(false);
  const {setNodes} = useReactFlow();
  const nodeStatus = useNodeStatus({
    nodeId: props.id,
    channel: CLIENT_AGENT_CHANNEL_NAME,
    topic: "status",
    refreshToken: fetchClientAgentRealtimeToken,
  });

  const handleSubmit = (values:ClientAgentFormValues) => {
    setNodes((nodes) => nodes.map((node) =>{
      if(node.id === props.id) {
        return {
          ...node,
          data:{
            ...node.data,
            ...values
          }
        }
      }
      return node;
    }))
  };

  const handleOpenSettings = () => {
    setDialogOpen(true);
  };

  const nodeData = props.data;
  const description = nodeData.prompt
    ? `Prompt: ${nodeData.prompt.substring(0, 30)}${
        nodeData.prompt.length > 30 ? "..." : ""
      }`
    : "No prompt set";

  return (
    <>
      <ClientAgentDialog
      open={dialogOpen}
      onOpenChange={setDialogOpen}
      onSubmit={handleSubmit}
      defaultValues={nodeData}
      />
        <BaseExecutionNode
          {...props}
          id={props.id}
          icon={"/logo/agent.png"}
          name="Client Agent"
          status={nodeStatus}
          description={description}
          onSettings={handleOpenSettings}
          onDoubleClick={handleOpenSettings}
        />
    </>
  );
});

ClientAgentNode.displayName = "ClientAgentNode";
