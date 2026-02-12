/**
 * Stacks Escrow Service
 * Interacts with the Clarity agent-escrow contract for payment lock/release/refund
 */

import {
  makeContractCall,
  broadcastTransaction,
  principalCV,
  uintCV,
  callReadOnlyFunction,
  cvToJSON,
  PostConditionMode,
  AnchorMode,
} from "@stacks/transactions";
import { StacksTestnet } from "@stacks/network";
import prisma from "../db";
import { decrypt } from "../encryption";

// Contract configuration
const ESCROW_CONTRACT = {
  address: process.env.ESCROW_CONTRACT_ADDRESS || "ST1PQHQKV0RJXZFY1DGX8MNSNYVE3VGZJSRTPGZGM",
  name: "agent-escrow",
  network: new StacksTestnet(),
} as const;

export interface CreateEscrowParams {
  clientWorkflowId: string;
  agentAddress: string;
  amountMicroSTX: bigint;
}

export interface EscrowResult {
  success: boolean;
  escrowId?: string;
  txId?: string;
  explorerUrl?: string;
  error?: string;
}

/**
 * Create an escrow - locks STX in the contract
 */
export async function createEscrow(
  params: CreateEscrowParams
): Promise<EscrowResult> {
  const { clientWorkflowId, agentAddress, amountMicroSTX } = params;

  try {
    const workflow = await prisma.workflow.findUnique({
      where: { id: clientWorkflowId },
    });

    if (!workflow?.privateKey) {
      return { success: false, error: "Client workflow not found or has no private key" };
    }

    const privateKey = decrypt(workflow.privateKey);
    if (!privateKey) {
      return { success: false, error: "Failed to decrypt private key" };
    }

    const tx = await makeContractCall({
      contractAddress: ESCROW_CONTRACT.address,
      contractName: ESCROW_CONTRACT.name,
      functionName: "create-escrow",
      functionArgs: [
        principalCV(agentAddress),
        uintCV(amountMicroSTX),
      ],
      senderKey: privateKey,
      network: ESCROW_CONTRACT.network,
      postConditionMode: PostConditionMode.Allow,
      anchorMode: AnchorMode.Any,
    });

    const result = await broadcastTransaction(tx, ESCROW_CONTRACT.network);

    if (typeof result === "object" && "error" in result) {
      return { success: false, error: `Broadcast failed: ${result.error}` };
    }

    const txId = typeof result === "string" ? result : (result as any).txid;

    return {
      success: true,
      txId,
      explorerUrl: `https://explorer.stacks.co/txid/${txId}?chain=testnet`,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Escrow creation failed",
    };
  }
}

/**
 * Complete an escrow - arbiter releases funds to agent
 */
export async function completeEscrow(
  escrowId: number,
  arbiterPrivateKey: string
): Promise<EscrowResult> {
  try {
    const tx = await makeContractCall({
      contractAddress: ESCROW_CONTRACT.address,
      contractName: ESCROW_CONTRACT.name,
      functionName: "complete-escrow",
      functionArgs: [uintCV(escrowId)],
      senderKey: arbiterPrivateKey,
      network: ESCROW_CONTRACT.network,
      postConditionMode: PostConditionMode.Allow,
      anchorMode: AnchorMode.Any,
    });

    const result = await broadcastTransaction(tx, ESCROW_CONTRACT.network);

    if (typeof result === "object" && "error" in result) {
      return { success: false, error: `Broadcast failed: ${result.error}` };
    }

    const txId = typeof result === "string" ? result : (result as any).txid;

    return {
      success: true,
      escrowId: escrowId.toString(),
      txId,
      explorerUrl: `https://explorer.stacks.co/txid/${txId}?chain=testnet`,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Escrow completion failed",
    };
  }
}

/**
 * Refund an escrow - arbiter returns funds to client
 */
export async function refundEscrow(
  escrowId: number,
  arbiterPrivateKey: string
): Promise<EscrowResult> {
  try {
    const tx = await makeContractCall({
      contractAddress: ESCROW_CONTRACT.address,
      contractName: ESCROW_CONTRACT.name,
      functionName: "refund-escrow",
      functionArgs: [uintCV(escrowId)],
      senderKey: arbiterPrivateKey,
      network: ESCROW_CONTRACT.network,
      postConditionMode: PostConditionMode.Allow,
      anchorMode: AnchorMode.Any,
    });

    const result = await broadcastTransaction(tx, ESCROW_CONTRACT.network);

    if (typeof result === "object" && "error" in result) {
      return { success: false, error: `Broadcast failed: ${result.error}` };
    }

    const txId = typeof result === "string" ? result : (result as any).txid;

    return {
      success: true,
      escrowId: escrowId.toString(),
      txId,
      explorerUrl: `https://explorer.stacks.co/txid/${txId}?chain=testnet`,
    };
  } catch (error) {
    return {
      success: false,
      error: error instanceof Error ? error.message : "Escrow refund failed",
    };
  }
}

/**
 * Get escrow details from the contract (read-only)
 */
export async function getEscrow(
  escrowId: number
): Promise<{
  client: string;
  agent: string;
  amount: number;
  status: number;
  createdAt: number;
} | null> {
  try {
    const result = await callReadOnlyFunction({
      contractAddress: ESCROW_CONTRACT.address,
      contractName: ESCROW_CONTRACT.name,
      functionName: "get-escrow",
      functionArgs: [uintCV(escrowId)],
      senderAddress: ESCROW_CONTRACT.address,
      network: ESCROW_CONTRACT.network,
    });

    const json = cvToJSON(result);
    if (!json || json.type === "none") return null;

    const val = json.value;
    return {
      client: val.client.value,
      agent: val.agent.value,
      amount: parseInt(val.amount.value),
      status: parseInt(val.status.value),
      createdAt: parseInt(val["created-at"].value),
    };
  } catch (error) {
    console.error("Failed to get escrow:", error);
    return null;
  }
}
