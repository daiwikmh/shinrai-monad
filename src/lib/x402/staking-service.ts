/**
 * AgentStaking Service
 * Handles stake deposits and escrow management for service agents
 */

import {
  createWalletClient,
  createPublicClient,
  http,
  type Address,
  parseUnits,
  encodeFunctionData,
  keccak256,
  toHex,
} from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { monadtestnet } from "./monad-chain";
import { decrypt } from "../encryption";
import prisma from "../db";
import { AGENT_STAKING_CONFIG, AGENT_STAKING_ABI } from "../../../contracts/abi";

// USDC ERC-20 ABI (approve function for staking)
const USDC_ABI = [
  {
    name: "approve",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [
      { name: "spender", type: "address" },
      { name: "amount", type: "uint256" },
    ],
    outputs: [{ name: "", type: "bool" }],
  },
] as const;

export interface DepositStakeParams {
  workflowId: string; // Service agent workflow ID
  amount: number; // Amount in USDC (e.g., 0.1)
}

export interface DepositStakeResult {
  success: boolean;
  transactionHash?: string;
  blockNumber?: bigint;
  stakeAmount: number;
  agentAddress: string;
  explorerUrl?: string;
  error?: string;
}

/**
 * Deposit stake for a service agent to become registered
 * Requires USDC approval + depositStake transaction
 */
export async function depositStake(
  params: DepositStakeParams
): Promise<DepositStakeResult> {
  const { workflowId, amount } = params;

  try {
    console.log("🔐 Service agent depositing stake:", {
      workflowId,
      amount: `${amount} USDC`,
    });

    // Validate minimum stake
    if (amount < AGENT_STAKING_CONFIG.minimumStake) {
      return {
        success: false,
        error: `Minimum stake is ${AGENT_STAKING_CONFIG.minimumStake} USDC`,
        stakeAmount: amount,
        agentAddress: "unknown",
      };
    }

    // Get service workflow's private key
    const serviceWorkflow = await prisma.workflow.findUnique({
      where: { id: workflowId },
    });

    if (!serviceWorkflow?.privateKey || !serviceWorkflow?.address) {
      return {
        success: false,
        error: "Service workflow not found or has no wallet",
        stakeAmount: amount,
        agentAddress: "unknown",
      };
    }

    // Decrypt private key
    const privateKey = decrypt(serviceWorkflow.privateKey);
    if (!privateKey) {
      return {
        success: false,
        error: "Failed to decrypt private key",
        stakeAmount: amount,
        agentAddress: serviceWorkflow.address,
      };
    }

    // Create account and clients
    const account = privateKeyToAccount(privateKey as `0x${string}`);
    const walletClient = createWalletClient({
      account,
      chain: monadtestnet,
      transport: http(),
    });

    const publicClient = createPublicClient({
      chain: monadtestnet,
      transport: http(),
    });

    console.log("📝 Agent wallet:", account.address);

    // Convert amount to USDC atomic units (6 decimals)
    const amountInAtomicUnits = parseUnits(amount.toString(), 6);

    // Step 1: Approve USDC spending by AgentStaking contract
    console.log("✅ Step 1/2: Approving USDC...");
    const approveData = encodeFunctionData({
      abi: USDC_ABI,
      functionName: "approve",
      args: [AGENT_STAKING_CONFIG.address as Address, amountInAtomicUnits],
    });

    const approveTxHash = await walletClient.sendTransaction({
      to: AGENT_STAKING_CONFIG.usdc as Address,
      data: approveData,
      gas: 100000n,
    });

    console.log("⏳ Approval tx sent:", approveTxHash);

    const approveReceipt = await publicClient.waitForTransactionReceipt({
      hash: approveTxHash,
      timeout: 60_000,
    });

    if (approveReceipt.status !== "success") {
      return {
        success: false,
        error: "USDC approval failed",
        transactionHash: approveTxHash,
        stakeAmount: amount,
        agentAddress: account.address,
        explorerUrl: `https://testnet.monadvision.com/tx/${approveTxHash}`,
      };
    }

    console.log("✅ USDC approved!");

    // Step 2: Deposit stake
    console.log("💰 Step 2/2: Depositing stake...");
    const depositData = encodeFunctionData({
      abi: AGENT_STAKING_ABI,
      functionName: "depositStake",
      args: [amountInAtomicUnits],
    });

    const depositTxHash = await walletClient.sendTransaction({
      to: AGENT_STAKING_CONFIG.address as Address,
      data: depositData,
      gas: 300000n,
    });

    console.log("⏳ Deposit tx sent:", depositTxHash);

    const depositReceipt = await publicClient.waitForTransactionReceipt({
      hash: depositTxHash,
      timeout: 60_000,
    });

    if (depositReceipt.status !== "success") {
      return {
        success: false,
        error: "Stake deposit transaction reverted",
        transactionHash: depositTxHash,
        stakeAmount: amount,
        agentAddress: account.address,
        explorerUrl: `https://testnet.monadvision.com/tx/${depositTxHash}`,
      };
    }

    console.log("✅ Stake deposited successfully!", {
      txHash: depositTxHash,
      blockNumber: depositReceipt.blockNumber,
    });

    // Update workflow with stake info
    await prisma.workflow.update({
      where: { id: workflowId },
      data: {
        metadata: {
          ...(serviceWorkflow.metadata as any),
          stakeAmount: amount,
          stakeTransactionHash: depositTxHash,
          stakeBlockNumber: depositReceipt.blockNumber.toString(),
          isStaked: true,
        },
      },
    });

    return {
      success: true,
      transactionHash: depositTxHash,
      blockNumber: depositReceipt.blockNumber,
      stakeAmount: amount,
      agentAddress: account.address,
      explorerUrl: `https://testnet.monadvision.com/tx/${depositTxHash}`,
    };
  } catch (error) {
    console.error("❌ Stake deposit failed:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Stake deposit failed",
      stakeAmount: amount,
      agentAddress: "unknown",
    };
  }
}

export interface CreateEscrowParams {
  clientWorkflowId: string; // Client workflow ID (payer)
  serviceAgentAddress: string; // Service agent wallet address
  amount: number; // Payment amount in USDC
  sessionId: string; // Unique session identifier
}

export interface CreateEscrowResult {
  success: boolean;
  escrowId?: string;
  transactionHash?: string;
  blockNumber?: bigint;
  amount: number;
  explorerUrl?: string;
  error?: string;
}

/**
 * Create payment escrow for service execution
 * Client locks payment in escrow until service completes
 */
export async function createPaymentEscrow(
  params: CreateEscrowParams
): Promise<CreateEscrowResult> {
  const { clientWorkflowId, serviceAgentAddress, amount, sessionId } = params;

  try {
    console.log("🔒 Creating payment escrow:", {
      clientWorkflowId,
      serviceAgentAddress,
      amount: `${amount} USDC`,
      sessionId,
    });

    // Get client workflow's private key
    const clientWorkflow = await prisma.workflow.findUnique({
      where: { id: clientWorkflowId },
    });

    if (!clientWorkflow?.privateKey || !clientWorkflow?.address) {
      return {
        success: false,
        error: "Client workflow not found or has no wallet",
        amount,
      };
    }

    // Decrypt private key
    const privateKey = decrypt(clientWorkflow.privateKey);
    if (!privateKey) {
      return {
        success: false,
        error: "Failed to decrypt private key",
        amount,
      };
    }

    // Create account and clients
    const account = privateKeyToAccount(privateKey as `0x${string}`);
    const walletClient = createWalletClient({
      account,
      chain: monadtestnet,
      transport: http(),
    });

    const publicClient = createPublicClient({
      chain: monadtestnet,
      transport: http(),
    });

    // Convert amount to USDC atomic units (6 decimals)
    const amountInAtomicUnits = parseUnits(amount.toString(), 6);

    // Generate unique payment ID to prevent replay attacks
    const paymentId = keccak256(
      toHex(
        `${clientWorkflowId}-${serviceAgentAddress}-${sessionId}-${Date.now()}`
      )
    );

    // Step 1: Approve USDC spending by AgentStaking contract
    console.log("✅ Step 1/2: Approving USDC for escrow...");
    const approveData = encodeFunctionData({
      abi: USDC_ABI,
      functionName: "approve",
      args: [AGENT_STAKING_CONFIG.address as Address, amountInAtomicUnits],
    });

    const approveTxHash = await walletClient.sendTransaction({
      to: AGENT_STAKING_CONFIG.usdc as Address,
      data: approveData,
      gas: 100000n,
    });

    const approveReceipt = await publicClient.waitForTransactionReceipt({
      hash: approveTxHash,
      timeout: 60_000,
    });

    if (approveReceipt.status !== "success") {
      return {
        success: false,
        error: "USDC approval failed for escrow",
        transactionHash: approveTxHash,
        amount,
        explorerUrl: `https://testnet.monadvision.com/tx/${approveTxHash}`,
      };
    }

    console.log("✅ USDC approved for escrow!");

    // Step 2: Create escrow
    console.log("🔐 Step 2/2: Creating escrow...");
    const escrowData = encodeFunctionData({
      abi: AGENT_STAKING_ABI,
      functionName: "createEscrow",
      args: [
        serviceAgentAddress as Address,
        amountInAtomicUnits,
        sessionId,
        paymentId,
      ],
    });

    const escrowTxHash = await walletClient.sendTransaction({
      to: AGENT_STAKING_CONFIG.address as Address,
      data: escrowData,
      gas: 400000n,
    });

    console.log("⏳ Escrow tx sent:", escrowTxHash);

    const escrowReceipt = await publicClient.waitForTransactionReceipt({
      hash: escrowTxHash,
      timeout: 60_000,
    });

    if (escrowReceipt.status !== "success") {
      return {
        success: false,
        error: "Escrow creation transaction reverted",
        transactionHash: escrowTxHash,
        amount,
        explorerUrl: `https://testnet.monadvision.com/tx/${escrowTxHash}`,
      };
    }

    // Extract escrow ID from event logs
    const escrowCreatedEvent = escrowReceipt.logs.find(
      (log) =>
        log.topics[0] ===
        keccak256(
          toHex("EscrowCreated(bytes32,address,address,uint256)")
        )
    );

    const escrowId = escrowCreatedEvent?.topics[1] || "unknown";

    console.log("✅ Escrow created successfully!", {
      escrowId,
      txHash: escrowTxHash,
      blockNumber: escrowReceipt.blockNumber,
    });

    return {
      success: true,
      escrowId,
      transactionHash: escrowTxHash,
      blockNumber: escrowReceipt.blockNumber,
      amount,
      explorerUrl: `https://testnet.monadvision.com/tx/${escrowTxHash}`,
    };
  } catch (error) {
    console.error("❌ Escrow creation failed:", error);
    return {
      success: false,
      error: error instanceof Error ? error.message : "Escrow creation failed",
      amount,
    };
  }
}

/**
 * Check if a service agent has sufficient stake
 */
export async function checkStakeStatus(
  agentAddress: string
): Promise<{
  hasMinimumStake: boolean;
  stakeAmount: number;
  lockedInEscrow: number;
  availableStake: number;
  isActive: boolean;
}> {
  try {
    const publicClient = createPublicClient({
      chain: monadtestnet,
      transport: http(),
    });

    // Read stake info from contract
    const stakeData = (await publicClient.readContract({
      address: AGENT_STAKING_CONFIG.address as Address,
      abi: AGENT_STAKING_ABI,
      functionName: "stakes",
      args: [agentAddress as Address],
    })) as [bigint, bigint, bigint, boolean];

    const [amount, lockedInEscrow, , isActive] = stakeData;

    // Convert from atomic units to USDC
    const stakeAmount = Number(amount) / 1_000_000;
    const locked = Number(lockedInEscrow) / 1_000_000;
    const available = stakeAmount - locked;

    const hasMinimumStake = stakeAmount >= AGENT_STAKING_CONFIG.minimumStake;

    return {
      hasMinimumStake,
      stakeAmount,
      lockedInEscrow: locked,
      availableStake: available,
      isActive,
    };
  } catch (error) {
    console.error("Failed to check stake status:", error);
    return {
      hasMinimumStake: false,
      stakeAmount: 0,
      lockedInEscrow: 0,
      availableStake: 0,
      isActive: false,
    };
  }
}
