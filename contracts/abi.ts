/**
 * AgentStaking Contract ABI and Configuration
 * Deployed on Monad Testnet
 */

export const AGENT_STAKING_CONFIG = {
  address: "0xD5aD35Ed366fD5374b6a179A6da644f90581838D",
  usdc: "0x534b2f3A21130d7a60830c2Df862319e593943A3",
  arbiter: "0xC76F3E8e77cD40fAACf2C5F874774cAB1Ca9dB5d",
  minimumStake: 0.1, // USDC
  network: "monad-testnet",
  chainId: 10143,
} as const;

export const AGENT_STAKING_ABI = [
  // ============ Stake Management ============
  {
    name: "depositStake",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [{ name: "amount", type: "uint256" }],
    outputs: [],
  },
  {
    name: "requestWithdrawal",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [],
    outputs: [],
  },
  {
    name: "withdrawStake",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [],
    outputs: [],
  },
  {
    name: "cancelWithdrawal",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [],
    outputs: [],
  },

  // ============ Escrow Management ============
  {
    name: "createEscrow",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [
      { name: "agent", type: "address" },
      { name: "amount", type: "uint256" },
      { name: "sessionId", type: "string" },
      { name: "paymentId", type: "bytes32" },
    ],
    outputs: [{ name: "escrowId", type: "bytes32" }],
  },
  {
    name: "completeEscrow",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [{ name: "escrowId", type: "bytes32" }],
    outputs: [],
  },
  {
    name: "refundEscrow",
    type: "function",
    stateMutability: "nonpayable",
    inputs: [{ name: "escrowId", type: "bytes32" }],
    outputs: [],
  },

  // ============ View Functions ============
  {
    name: "stakes",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "agent", type: "address" }],
    outputs: [
      { name: "amount", type: "uint256" },
      { name: "lockedInEscrow", type: "uint256" },
      { name: "withdrawalRequest", type: "uint256" },
      { name: "isActive", type: "bool" },
    ],
  },
  {
    name: "hasMinimumStake",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "agent", type: "address" }],
    outputs: [{ name: "", type: "bool" }],
  },
  {
    name: "getAvailableStake",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "agent", type: "address" }],
    outputs: [{ name: "", type: "uint256" }],
  },
  {
    name: "getEscrow",
    type: "function",
    stateMutability: "view",
    inputs: [{ name: "escrowId", type: "bytes32" }],
    outputs: [
      {
        name: "",
        type: "tuple",
        components: [
          { name: "client", type: "address" },
          { name: "agent", type: "address" },
          { name: "amount", type: "uint256" },
          { name: "createdAt", type: "uint256" },
          { name: "status", type: "uint8" },
          { name: "sessionId", type: "string" },
        ],
      },
    ],
  },

  // ============ Events ============
  {
    name: "StakeDeposited",
    type: "event",
    inputs: [
      { name: "agent", type: "address", indexed: true },
      { name: "amount", type: "uint256", indexed: false },
      { name: "newTotal", type: "uint256", indexed: false },
    ],
  },
  {
    name: "EscrowCreated",
    type: "event",
    inputs: [
      { name: "escrowId", type: "bytes32", indexed: true },
      { name: "client", type: "address", indexed: true },
      { name: "agent", type: "address", indexed: true },
      { name: "amount", type: "uint256", indexed: false },
    ],
  },
  {
    name: "EscrowCompleted",
    type: "event",
    inputs: [
      { name: "escrowId", type: "bytes32", indexed: true },
      { name: "agent", type: "address", indexed: true },
      { name: "amount", type: "uint256", indexed: false },
    ],
  },
  {
    name: "EscrowRefunded",
    type: "event",
    inputs: [
      { name: "escrowId", type: "bytes32", indexed: true },
      { name: "client", type: "address", indexed: true },
      { name: "amount", type: "uint256", indexed: false },
    ],
  },
] as const;
