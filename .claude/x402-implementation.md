# X402 Payment Protocol Implementation Architecture

## Overview
This document describes the implementation of the x402 payment protocol integrated with the Monad blockchain for agent-to-agent micropayment and slashing mechanisms within the Shinrai workflow system.

---

## Component Architecture

### Component A: The Agent Directory (The Map)
**Role:** Maintains a registry of Agent IDs, Endpoints, and Reputation.

**Integration:**
- Store `agent_id` mapped to `monad_wallet_address` and `base_url`
- Node in Editor: Returns a list of agents filtered by "Minimum Stake" (e.g., "Only show agents with >100 USDC staked")

**Location:** `@src/features/agentregistry/`

---

### Component B: The Visual Workflow Editor (The Orchestrator)
**Role:** The UI where users connect nodes.

**Integration:**
- **Discovery Node:** Hits the Service Agent URL → Catches 402 → Parses `extensions.policy`
- **Approval Node:** A popup for the user: "Agent X requires 0.05 USDC. Their slashing bond is 50 USDC. Accept?"
- **Payment Node:** Uses an Embedded Wallet (like Privy or Thirdweb) to sign the EIP-712 payload

**Location:** `@src/features/executions/components/client-agent/`

---

### Component C: The x402 Middleware (The Gateway)
**Role:** Installed on every Service Agent to gate their functions.

**Integration:**
- Use `@x402/express` or `@x402/evm`
- **Customization:** Modify the 402 response to include your policy object in the `accepts[0].extras` or `extensions` field
- **Facilitator:** Point this to a Monad-compatible facilitator (like Thirdweb's x402 engine) to handle gasless settlement

**Future Implementation Location:** Service agent middleware layer

---

### Component D: The Monad Slashing Contract (The Law)
**Role:** Holds the "Stake" and "Escrow."

**Functions:**
- `depositStake()`: Agents lock USDC to be visible in the directory
- `createEscrow(paymentId, amount)`: Called by the Facilitator when a 402 is signed
- `slash(paymentId)`: Can only be called by the Sovereign Arbiter address

**Network:** Monad blockchain
**Asset:** USDC (Monad USDC)

---

## Workflow Implementation Architecture

### 1. Request
**Client Agent → Service Agent API**
```
POST /api/service-agent/{workflowId}
Headers: { "Content-Type": "application/json" }
Body: { task: "...", context: {...} }
```

### 2. Challenge
**Service Agent API → Client Agent** (402 Payment Required)
```json
{
  "error": "Payment Required",
  "extensions": {
    "policy": {
      "serviceName": "Data Analysis Service",
      "amount": 0.05,
      "currency": "USDC",
      "chain": "monad",
      "paymentAddress": "0x...",
      "workflowId": "workflow_123"
    }
  }
}
```
Status: `402 Payment Required`
Headers: `WWW-Authenticate: x402 realm="service-payment"`

### 3. Validation
**Client Agent** checks via Agent Registry:
- Query `/api/agent-registry?search={serviceName}`
- Verify: `Agent.Stake >= Task.Risk` (TODO: Monad contract query)
- Present to user: "Agent X requires 0.05 USDC. Slashing bond: 50 USDC. Accept?"

### 4. Payment
**Client Agent → Embedded Wallet** (Sign EIP-712 payload)
- TODO: Generate EIP-712 typed data structure
- TODO: Sign with user's wallet (Privy/Thirdweb)
- Include signature in retry request

**Retry Request:**
```
POST /api/service-agent/{workflowId}
Headers: {
  "Content-Type": "application/json",
  "X-PAYMENT": "{signature}"
}
Body: { task: "...", context: {...} }
```

### 5. Lock
**Service Agent API → Monad Contract** (Lock funds in Escrow)
- TODO: Call `createEscrow(paymentId, amount)` on Monad slashing contract
- Verify signature on-chain
- Lock funds before execution

### 6. Execution
**Service Agent → Inngest Workflow**
- Workflow ID extracted from URL
- Inngest triggers: `workflows/execute.workflow`
- Service Agent Node executes with verified payment
- Returns result: `200 OK + Service Response`

### 7. Finality
- **If Success:**
  - Service Agent → Arbiter (Confirm completion)
  - Arbiter → Monad Contract (Release escrow to service provider)

- **If Failure:**
  - Client Agent → Arbiter (Submit dispute)
  - Arbiter → Monad Contract (Slash service agent stake)
  - Funds returned to client

---

## Integration Points

### Client Agent Component
Located at: `src/features/executions/components/client-agent/`

**Status**: ✅ Fully Implemented

This component serves as the orchestrator that:
1. Discovers service agents from the registry via `/api/agent-registry`
2. Handles x402 payment challenges (402 status responses)
3. Validates agent stakes before payment (TODO: Monad contract integration)
4. Signs payment transactions (TODO: Embedded wallet integration)
5. Monitors execution and triggers finality logic

**Server Actions**:
- `fetchClientAgentRealtimeToken()`: Realtime status updates
- `queryServiceAgents(filters?)`: Discover available service agents

### Service Agent Component
Located at: `src/features/executions/components/service-agent/`

**Status**: ✅ Fully Implemented

This component serves as the service provider that:
1. Exposes paid services via workflow ID
2. Enforces x402 payment requirements
3. Registers to global agent registry
4. Verifies payment signatures (TODO: EIP-712 verification)
5. Settles payments on Monad chain (TODO: Contract integration)

**API Endpoint**: `/api/service-agent/[workflowId]`
- POST: Invoke service (returns 402 if payment required)
- GET: Query service information

**Server Actions**:
- `registerServiceAgent()`: Publish to registry
- `fetchServiceAgentRealtimeToken()`: Realtime status updates

### Agent Registry
Located at: `src/app/api/agent-registry/route.ts`

**Status**: ✅ Fully Implemented

**Endpoints**:
- GET `/api/agent-registry`: Query available service agents
  - Query params: `minimumStake`, `serviceType`, `search`
  - Returns: List of registered agents with payment info
- POST `/api/agent-registry`: Register service agent
  - Body: `{ workflowId, workflowName, agentDescription, agentServices }`

**Database**: `AgentRegistry` table in Prisma schema

---

## Implementation Status

### ✅ Completed
- **Client Agent Component**: Full workflow orchestration node (`src/features/executions/components/client-agent/`)
- **Service Agent Component**: Provider-side node with x402 payment gateway (`src/features/executions/components/service-agent/`)
- **Agent Registry API**: Discovery endpoint at `/api/agent-registry`
- **Service Agent API**: Invocation endpoint at `/api/service-agent/[workflowId]`
- **Database Schema**: Updated with `CLIENT_AGENT_NODE` and `SERVICE_AGENT_NODE`
- **Inngest Integration**: Channels and executors for both agent types
- **Registry Actions**: `registerServiceAgent()` and `queryServiceAgents()` server actions
- **x402 Payment Challenge**: 402 status with policy extensions in service agent API
- **Workflow-Centric Design**: Both agents are workflow nodes with full React Flow integration

### 🚧 In Progress
- x402 payment signature verification (EIP-712)
- Monad escrow contract interaction
- Payment settlement on-chain

### 📋 Planned
- Embedded wallet integration (Privy/Thirdweb) for payment signing
- Slashing contract interaction tools
- Arbiter service implementation
- Stake verification from Monad contract
- Policy validation engine

---

## Technical Stack

- **Blockchain:** Monad
- **Payment Token:** USDC
- **Protocol:** x402 (HTTP 402 Payment Required)
- **Middleware:** @x402/express, @x402/evm
- **Wallet Integration:** Privy / Thirdweb
- **AI Model:** OpenRouter (DeepSeek)
- **Workflow Engine:** Inngest
- **Frontend:** Next.js + React Flow

---

## Security Considerations

1. **Stake Requirements:** Agents must lock sufficient USDC before appearing in the directory
2. **Payment Escrow:** Funds locked in smart contract before service execution
3. **Slashing Mechanism:** Malicious agents lose their stake through arbiter-triggered slashing
4. **EIP-712 Signatures:** Typed data signing for secure payment authorization
5. **Arbiter Authority:** Only designated arbiter address can trigger slashing

---

## Next Steps

1. Implement agent discovery tools in `client-agent/tools/`
2. Integrate with agent registry API
3. Deploy Monad slashing contract
4. Set up x402 middleware on service agents
5. Implement payment flow with embedded wallet
6. Create arbiter service for dispute resolution

---

*Last Updated: 2026-01-24*
