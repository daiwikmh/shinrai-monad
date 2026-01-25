/**
 * Agent Staking Contract Integration
 * Interact with the AgentStaking contract on Monad for stake and escrow management
 */

import { createPublicClient, createWalletClient, http, parseUnits, formatUnits, type Address } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { monadtestnet } from "@/lib/x402/monad-chain";
import prisma from "@/lib/db";
import { decrypt } from "@/lib/encryption";

// Contract ABI (minimal - add full ABI from compilation)
const STAKING_ABI = [
  {
    "inputs": [{"internalType": "uint256", "name": "amount", "type": "uint256"}],
    "name": "depositStake",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "requestWithdrawal",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [],
    "name": "withdrawStake",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [
      {"internalType": "address", "name": "agent", "type": "address"},
      {"internalType": "uint256", "name": "amount", "type": "uint256"},
      {"internalType": "string", "name": "sessionId", "type": "string"},
      {"internalType": "bytes32", "name": "paymentId", "type": "bytes32"}
    ],
    "name": "createEscrow",
    "outputs": [{"internalType": "bytes32", "name": "escrowId", "type": "bytes32"}],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [{"internalType": "bytes32", "name": "escrowId", "type": "bytes32"}],
    "name": "completeEscrow",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [{"internalType": "bytes32", "name": "escrowId", "type": "bytes32"}],
    "name": "refundEscrow",
    "outputs": [],
    "stateMutability": "nonpayable",
    "type": "function"
  },
  {
    "inputs": [{"internalType": "address", "name": "agent", "type": "address"}],
    "name": "hasMinimumStake",
    "outputs": [{"internalType": "bool", "name": "", "type": "bool"}],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [{"internalType": "address", "name": "agent", "type": "address"}],
    "name": "getAvailableStake",
    "outputs": [{"internalType": "uint256", "name": "", "type": "uint256"}],
    "stateMutability": "view",
    "type": "function"
  },
  {
    "inputs": [{"internalType": "address", "name": "", "type": "address"}],
    "name": "stakes",
    "outputs": [
      {"internalType": "uint256", "name": "amount", "type": "uint256"},
      {"internalType": "uint256", "name": "lockedInEscrow", "type": "uint256"},
      {"internalType": "uint256", "name": "withdrawalRequest", "type": "uint256"},
      {"internalType": "bool", "name": "isActive", "type": "bool"}
    ],
    "stateMutability": "view",
    "type": "function"
  }
] as const;

const STAKING_CONTRACT_ADDRESS = process.env.MONAD_STAKING_CONTRACT as Address;

// Create public client for reading
const publicClient = createPublicClient({
  chain: monadtestnet,
  transport: http(),
});

/**
 * Get agent's stake information from contract
 */
export async function getAgentStake(agentAddress: Address) {
  if (!STAKING_CONTRACT_ADDRESS) {
    throw new Error("MONAD_STAKING_CONTRACT not configured");
  }

  const stake = await publicClient.readContract({
    address: STAKING_CONTRACT_ADDRESS,
    abi: STAKING_ABI,
    functionName: "stakes",
    args: [agentAddress],
  });

  return {
    amount: formatUnits(stake[0], 6), // USDC has 6 decimals
    lockedInEscrow: formatUnits(stake[1], 6),
    withdrawalRequest: Number(stake[2]),
    isActive: stake[3],
  };
}

/**
 * Check if agent has minimum stake required
 */
export async function hasMinimumStake(agentAddress: Address): Promise<boolean> {
  if (!STAKING_CONTRACT_ADDRESS) {
    return false; // Fail gracefully if contract not deployed
  }

  try {
    return await publicClient.readContract({
      address: STAKING_CONTRACT_ADDRESS,
      abi: STAKING_ABI,
      functionName: "hasMinimumStake",
      args: [agentAddress],
    });
  } catch (error) {
    console.error("Error checking minimum stake:", error);
    return false;
  }
}

/**
 * Deposit stake for service agent
 */
export async function depositStake(workflowId: string, amountUSDC: string) {
  if (!STAKING_CONTRACT_ADDRESS) {
    throw new Error("MONAD_STAKING_CONTRACT not configured");
  }

  // Get workflow wallet
  const workflow = await prisma.workflow.findUnique({
    where: { id: workflowId },
  });

  if (!workflow?.privateKey || !workflow?.address) {
    throw new Error("Workflow has no wallet configured");
  }

  const privateKey = decrypt(workflow.privateKey);
  const account = privateKeyToAccount(privateKey as `0x${string}`);

  const walletClient = createWalletClient({
    account,
    chain: monadtestnet,
    transport: http(),
  });

  // Convert USDC amount to proper units (6 decimals)
  const amount = parseUnits(amountUSDC, 6);

  // First approve USDC spending
  const USDC_ADDRESS = process.env.MONAD_USDC_ADDRESS as Address;
  if (!USDC_ADDRESS) {
    throw new Error("MONAD_USDC_ADDRESS not configured");
  }

  // Approve USDC (you'll need the ERC20 ABI)
  // await walletClient.writeContract({...});

  // Deposit stake
  const hash = await walletClient.writeContract({
    address: STAKING_CONTRACT_ADDRESS,
    abi: STAKING_ABI,
    functionName: "depositStake",
    args: [amount],
  });

  await publicClient.waitForTransactionReceipt({ hash });

  return { hash, amount: amountUSDC };
}

/**
 * Create escrow for payment
 */
export async function createPaymentEscrow(params: {
  clientWorkflowId: string;
  serviceAgentAddress: Address;
  amountUSDC: string;
  sessionId: string;
  paymentId: string;
}) {
  if (!STAKING_CONTRACT_ADDRESS) {
    throw new Error("MONAD_STAKING_CONTRACT not configured");
  }

  // Get client workflow wallet
  const workflow = await prisma.workflow.findUnique({
    where: { id: params.clientWorkflowId },
  });

  if (!workflow?.privateKey) {
    throw new Error("Client workflow has no wallet configured");
  }

  const privateKey = decrypt(workflow.privateKey);
  const account = privateKeyToAccount(privateKey as `0x${string}`);

  const walletClient = createWalletClient({
    account,
    chain: monadtestnet,
    transport: http(),
  });

  // Convert amount
  const amount = parseUnits(params.amountUSDC, 6);
  const paymentIdBytes = `0x${params.paymentId}` as `0x${string}`;

  // Create escrow
  const hash = await walletClient.writeContract({
    address: STAKING_CONTRACT_ADDRESS,
    abi: STAKING_ABI,
    functionName: "createEscrow",
    args: [params.serviceAgentAddress, amount, params.sessionId, paymentIdBytes],
  });

  const receipt = await publicClient.waitForTransactionReceipt({ hash });

  // Extract escrowId from event logs
  const escrowId = receipt.logs[0]?.topics[1] || "0x";

  return { escrowId, txHash: hash };
}

/**
 * Complete escrow and release payment to service agent
 * Only arbiter can call this
 */
export async function completeEscrow(escrowId: string) {
  if (!STAKING_CONTRACT_ADDRESS) {
    throw new Error("MONAD_STAKING_CONTRACT not configured");
  }

  // Get arbiter private key
  const arbiterKey = process.env.ARBITER_PRIVATE_KEY;
  if (!arbiterKey) {
    throw new Error("ARBITER_PRIVATE_KEY not configured");
  }

  const account = privateKeyToAccount(arbiterKey as `0x${string}`);

  const walletClient = createWalletClient({
    account,
    chain: monadtestnet,
    transport: http(),
  });

  const hash = await walletClient.writeContract({
    address: STAKING_CONTRACT_ADDRESS,
    abi: STAKING_ABI,
    functionName: "completeEscrow",
    args: [`0x${escrowId}` as `0x${string}`],
  });

  await publicClient.waitForTransactionReceipt({ hash });

  return { txHash: hash };
}

/**
 * Refund escrow to client
 */
export async function refundEscrow(escrowId: string) {
  if (!STAKING_CONTRACT_ADDRESS) {
    throw new Error("MONAD_STAKING_CONTRACT not configured");
  }

  const arbiterKey = process.env.ARBITER_PRIVATE_KEY;
  if (!arbiterKey) {
    throw new Error("ARBITER_PRIVATE_KEY not configured");
  }

  const account = privateKeyToAccount(arbiterKey as `0x${string}`);

  const walletClient = createWalletClient({
    account,
    chain: monadtestnet,
    transport: http(),
  });

  const hash = await walletClient.writeContract({
    address: STAKING_CONTRACT_ADDRESS,
    abi: STAKING_ABI,
    functionName: "refundEscrow",
    args: [`0x${escrowId}` as `0x${string}`],
  });

  await publicClient.waitForTransactionReceipt({ hash });

  return { txHash: hash };
}
