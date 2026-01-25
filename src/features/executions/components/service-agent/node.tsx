"use client";

import { type Node, type NodeProps, useReactFlow } from "@xyflow/react";
import { memo, useState } from "react";
import { BaseExecutionNode } from "@/features/executions/components/base-execution-node";
import { ServiceAgentDialog, ServiceAgentFormValues } from "./dialog";
import { useNodeStatus } from "../../hooks/use-node-status";
import { fetchServiceAgentRealtimeToken } from "./actions";
import { SERVICE_AGENT_CHANNEL_NAME } from "@/inngest/channels/service-agent";

type ServiceAgentNodeData = {
  variableName?: string;
  serviceName?: string;
  serviceDescription?: string;
  serviceTools?: string;
  model?: string;
  paymentRequired?: boolean;
  paymentAmount?: number;
  maxRetries?: number;
  maxTokens?: number;
  systemPrompt?: string | undefined;
  registerToRegistry?: boolean;
};

type ServiceAgentNodeType = Node<ServiceAgentNodeData>;

export const ServiceAgentNode = memo((props: NodeProps<ServiceAgentNodeType>) => {
  const [dialogOpen, setDialogOpen] = useState(false);
  const {setNodes} = useReactFlow();
  const nodeStatus = useNodeStatus({
    nodeId: props.id,
    channel: SERVICE_AGENT_CHANNEL_NAME,
    topic: "status",
    refreshToken: fetchServiceAgentRealtimeToken,
  });

  const handleSubmit = (values:ServiceAgentFormValues) => {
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
  const description = nodeData.serviceName
    ? `Service: ${nodeData.serviceName}${nodeData.paymentRequired ? ` (${nodeData.paymentAmount} USDC)` : ''}`
    : "No service configured";

  return (
    <>
      <ServiceAgentDialog
      open={dialogOpen}
      onOpenChange={setDialogOpen}
      onSubmit={handleSubmit}
      defaultValues={nodeData}
      />
        <BaseExecutionNode
          {...props}
          id={props.id}
          icon={"/logo/agent.png"}
          name="Service Agent"
          status={nodeStatus}
          description={description}
          onSettings={handleOpenSettings}
          onDoubleClick={handleOpenSettings}
        />
    </>
  );
});

ServiceAgentNode.displayName = "ServiceAgentNode";
