"use client";

import { type Node, type NodeProps, useReactFlow } from "@xyflow/react";
import { memo, useState } from "react";
import { BaseExecutionNode } from "@/features/executions/components/base-execution-node";
import { ServiceAgentDialog, ServiceAgentFormValues } from "./dialog";
import { useNodeStatus } from "../../hooks/use-node-status";
import { fetchServiceAgentRealtimeToken } from "./actions";
import { SERVICE_AGENT_CHANNEL_NAME } from "@/inngest/channels/service-agent";
import { toast } from "sonner";

type ServiceAgentNodeData = {
  variableName?: string;
  serviceName?: string;
  serviceDescription?: string;
  serviceTools?: string;
  model?: string;
  paymentRequired?: boolean;
  paymentAmount?: number;
  requireStake?: boolean;
  stakeAmount?: number;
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
    // Update node data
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

    // Show info about stake deposit
    if (values.requireStake && values.stakeAmount) {
      toast.info("Stake configured", {
        description: `${values.stakeAmount} USDC stake will be deposited when workflow is executed`,
      });
    }
  };

  const handleOpenSettings = () => {
    setDialogOpen(true);
  };

  const nodeData = props.data;
  const stakeInfo = nodeData.requireStake ? ` [Staked: ${nodeData.stakeAmount} USDC]` : '';
  const paymentInfo = nodeData.paymentRequired ? ` (${nodeData.paymentAmount} USDC/call)` : '';
  const description = nodeData.serviceName
    ? `Service: ${nodeData.serviceName}${paymentInfo}${stakeInfo}`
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
