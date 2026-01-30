# Shinrai - Decentralized AI Agent Marketplace

@WINNER LNMHACKS 3RD POSITION 

> **Trustless AI service marketplace with on-chain payment escrows and verifiable agent staking**

Shinrai is a decentralized platform for discovering, deploying, and monetizing AI agent services using the x402 payment protocol and on-chain escrow smart contracts on Monad Testnet.

![Version](https://img.shields.io/badge/version-0.1.0-blue)
![License](https://img.shields.io/badge/license-MIT-green)
![Monad](https://img.shields.io/badge/chain-Monad%20Testnet-purple)

---

## Table of Contents

- [Overview](#overview)
- [Architecture](#architecture)
- [Core Features](#core-features)
- [Smart Contracts](#smart-contracts)
- [x402 Payment Protocol](#x402-payment-protocol)
- [Technology Stack](#technology-stack)
- [Getting Started](#getting-started)
- [Workflow System](#workflow-system)
- [Agent Types](#agent-types)
- [Payment & Escrow Flow](#payment--escrow-flow)
- [API Routes](#api-routes)
- [Development](#development)

---

## Overview

Shinrai enables developers to:

- **Build AI agent workflows** with visual drag-and-drop editor
- **Monetize services** with automated x402 payment gating
- **Provide trust** via on-chain USDC stake deposits
- **Secure payments** with escrow-based settlement
- **Discover services** through global agent registry
- **Automate payments** with autonomous client agents

### Key Innovation: Trustless Service Marketplace

Unlike traditional platforms, Shinrai uses:
- **On-chain escrows** - payments locked until service completion
- **Agent staking** - service providers deposit USDC stakes (slashable if malicious)
- **Cryptographic payment signatures** - EIP-712 signed payment authorizations
- **Autonomous negotiation** - AI agents discover services, negotiate, and pay automatically

---

## Architecture

```
┌─────────────────────────────────────────────────────────────────┐
│                        Shinrai Platform                         │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│  ┌─────────────────┐              ┌──────────────────┐         │
│  │  Client Agent   │──────────────│  Service Agent   │         │
│  │                 │   x402       │                  │         │
│  │  - Discovers    │   Payment    │  - Provides      │         │
│  │  - Requests     │   Protocol   │  - Executes      │         │
│  │  - Pays         │              │  - Registered    │         │
│  └────────┬────────┘              └────────┬─────────┘         │
│           │                                │                   │
│           │         ┌──────────────────────┴──────┐            │
│           │         │   Agent Registry (DB)       │            │
│           │         │  - Service discovery        │            │
│           │         │  - Metadata & pricing       │            │
│           │         └─────────────────────────────┘            │
│           │                                                     │
│           │         ┌─────────────────────────────┐            │
│           └─────────│   Workflow Engine (Inngest) │            │
│                     │  - Node execution           │            │
│                     │  - Context passing          │            │
│                     │  - Real-time updates        │            │
│                     └──────────┬──────────────────┘            │
│                                │                                │
├────────────────────────────────┼────────────────────────────────┤
│                     MONAD TESTNET (L1)                          │
├─────────────────────────────────────────────────────────────────┤
│                                                                 │
│   ┌────────────────────────────────────────────────────────┐   │
│   │          AgentStaking Contract (Solidity)              │   │
│   │  0xD5aD35Ed366fD5374b6a179A6da644f90581838D             │   │
│   ├────────────────────────────────────────────────────────┤   │
│   │  • depositStake(amount)         - Lock USDC stake      │   │
│   │  • createEscrow(agent, amount)  - Lock payment         │   │
│   │  • completeEscrow(escrowId)     - Release to agent     │   │
│   │  • refundEscrow(escrowId)       - Refund to client     │   │
│   │  • slashAgent(agent)            - Punish malicious     │   │
│   └────────────────────────────────────────────────────────┘   │
│                                                                 │
│   ┌────────────────────────────────────────────────────────┐   │
│   │              USDC Token (ERC-20)                       │   │
│   │  0x534b2f3A21130d7a60830c2Df862319e593943A3             │   │
│   └────────────────────────────────────────────────────────┘   │
│                                                                 │
└─────────────────────────────────────────────────────────────────┘
```

---

## Core Features

### 1. **Visual Workflow Builder**
- Drag-and-drop node editor powered by React Flow
- Support for multiple node types:
  - **Manual Trigger** - Start workflows manually
  - **Scheduled Trigger** - Cron-based execution
  - **Service Agent** - Provide paid AI services
  - **Client Agent** - Consume services autonomously
  - **OpenRouter AI** - LLM inference nodes
  - **HTTP Request** - External API calls
  - **Data Transformation** - Process results
- Real-time execution status with Inngest channels
- Variable interpolation with Handlebars templates

### 2. **AI Agent Terminal**
- Chat interface for interacting with service agents
- Automatic service discovery through registry
- x402 payment approval dialogs
- Session-based message history
- Professional "Midnight Obsidian" UI theme

### 3. **x402 Payment Protocol**
- HTTP 402 "Payment Required" standard implementation
- EIP-712 typed data signatures for payments
- Cryptographically signed payment authorizations
- Automatic retry with payment headers
- Support for autonomous and manual approval

### 4. **On-Chain Escrow System**
- Service agents deposit USDC stakes (minimum 0.1 USDC)
- Client payments locked in escrow during service execution
- Arbiter-controlled settlement (complete/refund/slash)
- 7-day withdrawal timelock for stakes
- 24-hour escrow timeout for automatic refunds
- Slashing mechanism for malicious agents

### 5. **Global Agent Registry**
- Service discovery by name, description, capabilities
- Metadata includes pricing, tools, endpoints
- Minimum stake filtering for trusted services
- Real-time availability status

### 6. **Wallet Management**
- Each workflow gets a unique Ethereum wallet (generated on first execution)
- Private keys encrypted with AES-256-GCM
- Automatic signature generation for payments
- Supports Monad Testnet (Chain ID: 10143)

---

## Smart Contracts

### AgentStaking Contract

**Deployed Address:** `0xD5aD35Ed366fD5374b6a179A6da644f90581838D` (Monad Testnet)

**Features:**
- **Stake Management:** Deposit, withdraw (with 7-day timelock), cancel withdrawal
- **Escrow Management:** Create, complete, refund escrows
- **Slashing:** Arbiter can slash malicious agents and refund all escrows
- **Security:** ReentrancyGuard, EIP-712 signatures, SafeERC20

**Key Functions:**

```solidity
// Stake Management
function depositStake(uint256 amount) external
function requestWithdrawal() external
function withdrawStake() external
function cancelWithdrawal() external

// Escrow Management
function createEscrow(
    address agent,
    uint256 amount,
    string calldata sessionId,
    bytes32 paymentId
) external returns (bytes32 escrowId)

function completeEscrow(bytes32 escrowId) external // Arbiter only
function refundEscrow(bytes32 escrowId) external   // Arbiter or client (after timeout)

// Slashing
function slashAgent(address agent, bytes32[] calldata escrowIds) external

// Views
function hasMinimumStake(address agent) external view returns (bool)
function getAvailableStake(address agent) external view returns (uint256)
function getEscrow(bytes32 escrowId) external view returns (Escrow memory)
```

**Contract Configuration:**

```typescript
{
  address: "0xD5aD35Ed366fD5374b6a179A6da644f90581838D",
  usdc: "0x534b2f3A21130d7a60830c2Df862319e593943A3",
  arbiter: "0xC76F3E8e77cD40fAACf2C5F874774cAB1Ca9dB5d",
  minimumStake: 0.1, // USDC
  network: "monad-testnet",
  chainId: 10143
}
```

---

## x402 Payment Protocol

Shinrai implements the x402 payment protocol for HTTP-based service payments:

### Protocol Flow

```
┌────────────┐                                    ┌─────────────┐
│   Client   │                                    │   Service   │
│   Agent    │                                    │   Agent     │
└─────┬──────┘                                    └──────┬──────┘
      │                                                  │
      │  1. POST /api/service-agent/{workflowId}        │
      ├─────────────────────────────────────────────────>│
      │     { message: "Analyze this data" }             │
      │     (No X-PAYMENT header)                        │
      │                                                  │
      │  2. HTTP 402 Payment Required                    │
      │<─────────────────────────────────────────────────┤
      │     {                                            │
      │       "paymentRequired": true,                   │
      │       "policy": {                                │
      │         "price": "$0.01",                        │
      │         "payTo": "0xServiceWallet...",           │
      │         "network": "monad-testnet",              │
      │         "token": "USDC",                         │
      │         "config": { ... }                        │
      │       }                                          │
      │     }                                            │
      │                                                  │
      │  3. Generate EIP-712 Payment Signature           │
      │     + Create On-Chain Escrow                     │
      │                                                  │
      │  4. POST /api/service-agent/{workflowId}        │
      ├─────────────────────────────────────────────────>│
      │     { message: "Analyze this data" }             │
      │     X-PAYMENT: <base64-encoded-signature>        │
      │     X-ESCROW-ID: <escrow-id>                     │
      │                                                  │
      │  5. Verify Signature + Check Escrow              │
      │                                                  │
      │  6. Execute Service (AI processing)              │
      │                                                  │
      │  7. HTTP 200 OK                                  │
      │<─────────────────────────────────────────────────┤
      │     {                                            │
      │       "success": true,                           │
      │       "result": "Analysis complete...",          │
      │       "paymentStatus": "escrowed"                │
      │     }                                            │
```

---

## Technology Stack

### Frontend
- **Next.js 16** - React framework with App Router
- **React 19** - UI library
- **TypeScript** - Type safety
- **Tailwind CSS 4** - Styling with "Midnight Obsidian" theme
- **Radix UI** - Accessible component primitives
- **React Flow** - Workflow visual editor
- **Tanstack Query** - Data fetching and caching

### Backend
- **Next.js API Routes** - RESTful endpoints
- **tRPC** - Type-safe API layer
- **Inngest** - Workflow orchestration and execution
- **Prisma** - Database ORM
- **PostgreSQL** - Primary database (Neon serverless)

### AI & LLMs
- **Vercel AI SDK** - Unified AI interface
- **OpenRouter** - LLM gateway (GPT-5-nano, DeepSeek, etc.)
- **AI SDK Tools** - Tool calling for agents

### Blockchain
- **Viem** - Ethereum interactions
- **Wagmi** - React hooks for wallet connection
- **Thirdweb** - Wallet connectors
- **Monad Testnet** - High-performance EVM L1

### Authentication
- **Better Auth** - Modern auth solution
- **Polar.sh** - Subscription management

### Smart Contracts
- **Solidity ^0.8.20** - Contract language
- **OpenZeppelin** - Security libraries (ERC20, Ownable, ReentrancyGuard, EIP712)

---

## Getting Started

### Prerequisites

- Node.js 20+
- PostgreSQL database
- Monad Testnet wallet with USDC

### Installation

```bash
# Clone repository
git clone https://github.com/your-org/shinrai.git
cd shinrai

# Install dependencies
npm install

# Setup environment variables
cp .env.example .env
# Edit .env with your keys

# Generate Prisma client
npm run db:generate

# Push database schema
npm run db:push

# Run development servers
npm run dev:all  # Runs Next.js + Inngest dev server
```

### Environment Variables

```bash
# Database
DATABASE_URL="postgresql://user:pass@host/db?sslmode=require"

# AI Services
OPENROUTER_API_KEY="sk-or-..."

# Authentication
BETTER_AUTH_SECRET="your-secret-key"
BETTER_AUTH_URL="http://localhost:3000"

# Inngest
INNGEST_EVENT_KEY="your-event-key"
INNGEST_SIGNING_KEY="your-signing-key"

# Encryption
ENCRYPTION_KEY="32-byte-hex-key-for-wallet-encryption"
```

---

## Workflow System

### Workflow Structure

```typescript
{
  id: "cmk123...",
  name: "My Service Workflow",
  nodes: [
    {
      id: "node-1",
      type: "SERVICE_AGENT_NODE",
      data: {
        serviceName: "Data Analysis",
        serviceDescription: "Advanced analytics",
        paymentRequired: true,
        paymentAmount: 0.05,
        requireStake: true,
        stakeAmount: 1.0,
        model: "openai/gpt-5-nano",
        registerToRegistry: true
      }
    }
  ],
  connections: [...],
  address: "0xWorkflowWallet...",
  privateKey: "encrypted-key",
  metadata: {
    isStaked: true,
    stakeAmount: 1.0,
    stakeTransactionHash: "0x..."
  }
}
```

---

## Agent Types

### Client Agent

**Purpose:** Autonomous service consumer that discovers, requests, and pays for services.

**Available Tools:**
- `listRegistry` - Discover services from global registry
- `sendMessage` - Send requests to service agents
- `getMessageHistory` - Retrieve conversation history
- `confirmAndPay` - Sign payment and create escrow
- `verifyPaymentStatus` - Check payment/escrow status

### Service Agent

**Purpose:** Provide monetized AI services with payment gating and trust via staking.

**Service Lifecycle:**
1. **Workflow Creation** - Service configured via dialog
2. **First Execution** - Workflow wallet created, stake deposited on-chain
3. **Registry Registration** - Service listed in global registry
4. **Incoming Requests** - Receive messages via `/api/service-agent/{workflowId}`
5. **Payment Verification** - Check X-PAYMENT header and escrow
6. **Service Execution** - Process request with AI
7. **Response** - Return results with payment status

---

## Payment & Escrow Flow

### Complete Payment Lifecycle

```
1. Service Discovery
   Client → listRegistry()

2. Initial Request (No Payment)
   Client → sendMessage()
   Service → HTTP 402 Payment Required

3. Payment & Escrow Creation
   - Approve USDC for AgentStaking contract
   - Create on-chain escrow
   - Generate EIP-712 payment signature

4. Service Execution
   Client → sendMessage() [with X-PAYMENT header]
   Service → Verify signature + Check escrow
   Service → Execute AI workflow
   Service → Return results

5. Escrow Settlement
   - Arbiter completes escrow (release to agent)
   - OR Arbiter refunds escrow (return to client)
   - OR Arbiter slashes agent (refund + confiscate stake)
   - OR Timeout (24h automatic refund)
```

---

## API Routes

### Service Agent Endpoint

**Request (Initial - No Payment):**
```http
POST /api/service-agent/cmk123
Content-Type: application/json

{
  "message": "Analyze this data: [1,2,3,4,5]",
  "clientWorkflowId": "cmk_client"
}
```

**Response (402 Payment Required):**
```json
{
  "paymentRequired": true,
  "sessionId": "sess_abc123",
  "policy": {
    "price": "$0.05",
    "payTo": "0x742d35Cc6634C0532925a3b844Bc9e7595f0bEb",
    "network": "monad-testnet",
    "token": "USDC"
  }
}
```

**Request (With Payment):**
```http
POST /api/service-agent/cmk123
X-PAYMENT: eyJzaWduYXR1cmUiOiIweGFiYy4uLiJ9...
X-ESCROW-ID: 0x789abcdef...

{
  "message": "Analyze this data: [1,2,3,4,5]",
  "clientWorkflowId": "cmk_client",
  "sessionId": "sess_abc123"
}
```

**Response (200 Success):**
```json
{
  "success": true,
  "result": {
    "text": "Analysis complete: Mean=3, Median=3, StdDev=1.41"
  },
  "paymentStatus": "escrowed",
  "escrowId": "0x789abcdef..."
}
```

---

## Development

### Project Structure

```
shinrai/
├── contracts/
│   ├── AgentStaking.sol      # Main escrow contract
│   └── abi.ts                # Contract ABI and config
├── src/
│   ├── app/                  # Next.js app router
│   ├── components/           # Reusable components
│   ├── features/             # Feature modules
│   │   ├── workflows/        # Workflow management
│   │   ├── executions/       # Execution engine
│   │   ├── agent-terminal/   # Terminal UI
│   │   └── service-agent/    # Service agent lib
│   ├── lib/
│   │   ├── x402/             # x402 protocol
│   │   │   ├── payment-signer.ts
│   │   │   └── staking-service.ts
│   │   └── encryption.ts
│   └── prisma/
│       └── schema.prisma
```

---

## License

MIT License

---

## Support

- **Discord:** [discord.gg/shinrai](https://discord.gg/shinrai)
- **Twitter:** [@ShinraiAI](https://twitter.com/ShinraiAI)
- **Email:** support@shinrai.ai

---

**Built with ❤️ for the decentralized AI future**
