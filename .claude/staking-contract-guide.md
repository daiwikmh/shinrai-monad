# Agent Staking Contract Guide

## Overview

The AgentStaking contract provides stake management, payment escrow, and slashing functionality for Shinrai service agents on Monad blockchain.

---

## Contract Features

### 1. **Stake Management**
- Service agents deposit USDC to be listed in registry
- Minimum stake requirement enforced (default: 100 USDC)
- 7-day timelock for withdrawals
- Prevents withdrawal while escrows are active

### 2. **Payment Escrow**
- Locks client payment before service execution
- Automatically refunds after 24-hour timeout
- Arbiter-controlled completion/refund
- Prevents replay attacks with payment IDs

### 3. **Slashing Mechanism**
- Only arbiter can slash malicious agents
- Slashes entire stake
- Refunds all active escrows to affected clients
- Distributes slashed funds to treasury

### 4. **Security Features**
- EIP-712 integration ready
- Reentrancy guards
- Access control (owner, arbiter)
- Safe ERC20 transfers
- Timelock protections

---

## Deployment

### Prerequisites

```bash
# Install dependencies
npm install --save-dev hardhat @nomicfoundation/hardhat-toolbox

# Install OpenZeppelin contracts
npm install @openzeppelin/contracts
```

### Hardhat Configuration

Create `hardhat.config.ts`:

```typescript
import { HardhatUserConfig } from "hardhat/config";
import "@nomicfoundation/hardhat-toolbox";

const config: HardhatUserConfig = {
  solidity: {
    version: "0.8.20",
    settings: {
      optimizer: {
        enabled: true,
        runs: 200
      }
    }
  },
  networks: {
    monadTestnet: {
      url: "https://rpc-testnet.monadinfra.com",
      chainId: 10143,
      accounts: [process.env.DEPLOYER_PRIVATE_KEY!]
    }
  },
  etherscan: {
    apiKey: {
      monadTestnet: "not-needed" // Monad explorer may not need API key
    }
  }
};

export default config;
```

### Environment Variables

Add to `.env`:

```bash
# Deployment
DEPLOYER_PRIVATE_KEY=0x_your_deployer_private_key

# Contract Configuration
MONAD_USDC_ADDRESS=0x_usdc_contract_on_monad
ARBITER_ADDRESS=0x_your_arbiter_wallet_address

# After Deployment
MONAD_STAKING_CONTRACT=0x_deployed_contract_address
ARBITER_PRIVATE_KEY=0x_arbiter_private_key
```

### Deploy Contract

```bash
npx hardhat run contracts/deploy.ts --network monadTestnet
```

### Verify Contract

```bash
npx hardhat verify --network monadTestnet \
  DEPLOYED_CONTRACT_ADDRESS \
  "USDC_ADDRESS" \
  "ARBITER_ADDRESS" \
  "100000000"  # 100 USDC with 6 decimals
```

---

## Contract Integration

### Query Agent Stake

```typescript
import { getAgentStake, hasMinimumStake } from "@/lib/contracts/agent-staking";

// Check if agent has minimum stake
const hasStake = await hasMinimumStake("0xAgentAddress");

// Get detailed stake info
const stake = await getAgentStake("0xAgentAddress");
console.log({
  total: stake.amount,
  locked: stake.lockedInEscrow,
  available: parseFloat(stake.amount) - parseFloat(stake.lockedInEscrow),
  active: stake.isActive
});
```

### Service Agent: Deposit Stake

```typescript
import { depositStake } from "@/lib/contracts/agent-staking";

// Agent deposits 100 USDC to become active
await depositStake(workflowId, "100");
```

### Client: Create Payment Escrow

```typescript
import { createPaymentEscrow } from "@/lib/contracts/agent-staking";

const escrow = await createPaymentEscrow({
  clientWorkflowId: "client_workflow_id",
  serviceAgentAddress: "0xServiceAgentWallet",
  amountUSDC: "0.01",
  sessionId: "session_123",
  paymentId: "unique_payment_id"
});

console.log("Escrow created:", escrow.escrowId);
```

### Arbiter: Complete Payment

```typescript
import { completeEscrow } from "@/lib/contracts/agent-staking";

// After verifying service completion
await completeEscrow(escrowId);
```

### Arbiter: Refund Payment

```typescript
import { refundEscrow } from "@/lib/contracts/agent-staking";

// After verifying service failure or dispute
await refundEscrow(escrowId);
```

---

## Integration with Service Agent Flow

### Update service-agent-service.ts

```typescript
import { createPaymentEscrow, hasMinimumStake } from "@/lib/contracts/agent-staking";

// In sendMessageToServiceAgent function:

// 1. Verify agent has minimum stake
const hasStake = await hasMinimumStake(serviceWorkflow.address as Address);
if (!hasStake) {
  return {
    success: false,
    error: "Service agent does not have sufficient stake",
    status: 403,
  };
}

// 2. Create escrow when payment signature is provided
if (paymentSignature && session.paymentRequired) {
  const escrow = await createPaymentEscrow({
    clientWorkflowId,
    serviceAgentAddress: serviceWorkflow.address as Address,
    amountUSDC: session.paymentAmount.toString(),
    sessionId,
    paymentId: createId(), // Unique payment ID
  });

  // Store escrow ID in session
  await prisma.sessionStore.update({
    where: { sessionId },
    data: {
      paymentStatus: "paid",
      escrowId: escrow.escrowId,
      escrowTxHash: escrow.txHash,
    },
  });
}
```

### Update Agent Registry Queries

```typescript
import { hasMinimumStake } from "@/lib/contracts/agent-staking";

// In listRegistryTool:
const agentDetails = await Promise.all(
  agents.map(async (agent) => {
    const workflow = await prisma.workflow.findUnique({
      where: { id: agent.workflowId },
    });

    // Check on-chain stake
    const hasStake = await hasMinimumStake(workflow.address as Address);

    return {
      workflowId: agent.workflowId,
      name: agent.workflowname,
      hasMinimumStake: hasStake,
      // ... other fields
    };
  })
);
```

---

## Arbiter Setup

The arbiter is a trusted entity (can be DAO-controlled later) that:
1. Verifies service execution completion
2. Releases escrow payments to service agents
3. Handles disputes and refunds
4. Slashes malicious agents

### Automated Arbiter Service

Create `src/services/arbiter.ts`:

```typescript
import { completeEscrow, refundEscrow } from "@/lib/contracts/agent-staking";
import prisma from "@/lib/db";

/**
 * Monitor workflow executions and settle payments
 */
export async function monitorExecutions() {
  // Find completed executions with pending escrows
  const completedExecutions = await prisma.execution.findMany({
    where: {
      status: "COMPLETED",
      // escrowSettled: false, // Add this field to schema
    },
    include: {
      workflow: true,
    },
  });

  for (const execution of completedExecutions) {
    try {
      // Get session with escrow ID
      const session = await prisma.sessionStore.findFirst({
        where: {
          serviceWorkflowId: execution.workflowId,
          paymentStatus: "paid",
          // escrowId not null
        },
      });

      if (session?.escrowId) {
        // Complete escrow - release payment to service agent
        await completeEscrow(session.escrowId);

        // Update session
        await prisma.sessionStore.update({
          where: { sessionId: session.sessionId },
          data: { paymentStatus: "settled" },
        });

        console.log(`Escrow ${session.escrowId} completed for execution ${execution.id}`);
      }
    } catch (error) {
      console.error(`Failed to complete escrow for execution ${execution.id}:`, error);
    }
  }
}

// Run every 30 seconds
setInterval(monitorExecutions, 30000);
```

---

## Database Schema Updates

Add escrow fields to `SessionStore`:

```prisma
model SessionStore {
  id                String   @id @default(cuid())
  sessionId         String   @unique
  // ... existing fields ...

  // Escrow tracking
  escrowId          String?
  escrowTxHash      String?
  escrowStatus      String?  // "pending", "settled", "refunded", "slashed"

  @@map("session_store")
}
```

Run migration:

```bash
npx prisma migrate dev --name add_escrow_tracking
```

---

## Testing

### Test Stake Deposit

```typescript
// Service agent stakes 100 USDC
const tx = await depositStake(serviceWorkflowId, "100");
console.log("Stake deposited:", tx);

// Verify
const stake = await getAgentStake(serviceWorkflow.address);
console.log("Current stake:", stake.amount, "USDC");
```

### Test Payment Flow

```typescript
// 1. Client creates escrow
const escrow = await createPaymentEscrow({
  clientWorkflowId,
  serviceAgentAddress: serviceWallet,
  amountUSDC: "0.01",
  sessionId: "test_session",
  paymentId: "test_payment_1"
});

// 2. Service executes (simulated)
await new Promise(resolve => setTimeout(resolve, 5000));

// 3. Arbiter completes escrow
await completeEscrow(escrow.escrowId);

// 4. Verify service agent received payment
const newStake = await getAgentStake(serviceWallet);
console.log("Payment received. New available:",
  parseFloat(newStake.amount) - parseFloat(newStake.lockedInEscrow));
```

---

## Security Considerations

### 1. **Arbiter Key Management**
- Store arbiter private key in secure vault (AWS KMS, HashiCorp Vault)
- Use multi-sig for production arbiter
- Implement dispute resolution UI

### 2. **Minimum Stake**
- Set minimum based on risk assessment
- Higher stake = higher trust
- Adjust based on service type

### 3. **Escrow Timeout**
- 24 hours allows client to claim refund if service hangs
- Service agents should complete within this window
- Monitor for timeout patterns

### 4. **Slashing Criteria**
- Clear malicious behavior definitions
- Evidence collection
- Dispute resolution process
- Appeal mechanism

---

## Gas Optimization

### Batch Operations

For arbiter settling multiple escrows:

```solidity
// Add to contract
function batchCompleteEscrows(bytes32[] calldata escrowIds) external {
  // Complete multiple escrows in one transaction
}
```

### Indexing Events

Use The Graph or custom indexer to track:
- Stake deposits/withdrawals
- Escrow creations
- Escrow completions/refunds
- Slashing events

---

## Future Enhancements

### 1. **DAO Governance**
- Community votes on slashing
- Minimum stake adjustments
- Arbiter selection

### 2. **Tiered Staking**
- Bronze/Silver/Gold tiers
- Different visibility in registry
- Premium service badges

### 3. **Reputation System**
- On-chain completion rate
- Average escrow time
- Dispute history

### 4. **Insurance Pool**
- Community-funded insurance
- Cover client losses
- Reduce individual stakes

---

## Troubleshooting

### Issue: "InsufficientStake"
**Fix**: Agent must deposit minimum stake before being listed

### Issue: "EscrowNotFound"
**Fix**: Verify escrow ID is correct and exists on-chain

### Issue: "OnlyArbiter"
**Fix**: Only arbiter address can complete/slash escrows

### Issue: "StillHasActiveEscrows"
**Fix**: Agent cannot withdraw while escrows are active

---

## Resources

- **Contract**: `/contracts/AgentStaking.sol`
- **Integration**: `/src/lib/contracts/agent-staking.ts`
- **Deployment**: `/contracts/deploy.ts`
- **OpenZeppelin Docs**: https://docs.openzeppelin.com/contracts/
- **Monad Docs**: https://docs.monad.xyz

---

*Last Updated: 2026-01-24*
