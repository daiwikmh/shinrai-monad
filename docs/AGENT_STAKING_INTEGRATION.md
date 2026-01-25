# AgentStaking Contract Integration

## Overview

The AgentStaking contract provides a decentralized escrow and staking system for service agents on Monad testnet. This ensures trust and security for x402 payment protocol interactions.

## Contract Deployment

- **Contract Address**: `0xD5aD35Ed366fD5374b6a179A6da644f90581838D`
- **USDC Token**: `0x534b2f3A21130d7a60830c2Df862319e593943A3`
- **Arbiter**: `0xC76F3E8e77cD40fAACf2C5F874774cAB1Ca9dB5d`
- **Minimum Stake**: `0.1 USDC`
- **Network**: Monad Testnet (Chain ID: 10143)
- **Explorer**: https://testnet.monadvision.com

## Key Features

### 1. Service Agent Staking
- Service agents deposit USDC stake to become verified
- Minimum stake: 0.1 USDC (configurable)
- Stake provides trust and can be slashed if agent misbehaves
- Withdrawal requires 7-day timelock

### 2. Escrow-Based Payments
- Client payments locked in escrow until service completes
- Protects both client (can refund if service fails) and agent (guaranteed payment)
- Arbiter releases payment upon service completion
- 24-hour timeout for client to request refund if service doesn't complete

### 3. Slashing Protection
- Malicious agents can be slashed by arbiter
- Slashed stake goes to treasury
- Active escrows automatically refunded to clients

## Integration Points

### Service Agent Dialog (`src/features/executions/components/service-agent/dialog.tsx`)

**New Fields:**
- `requireStake`: Boolean - Enable staking for this service agent
- `stakeAmount`: Number - Amount of USDC to stake (minimum 0.1)

**Staking Process:**
1. User creates service agent node
2. Enables "Deposit Stake" option
3. Sets stake amount (e.g., 0.1 USDC)
4. Saves configuration
5. System automatically:
   - Approves USDC spending
   - Deposits stake to AgentStaking contract
   - Updates workflow metadata with stake info

**Code:**
```typescript
// Service agent deposits stake
const result = await depositServiceAgentStake({
  workflowId: serviceAgentId,
  stakeAmount: 0.1, // USDC
});
```

### Client Agent Payment (`src/features/executions/components/client-agent/tools/payment.ts`)

**Escrow Payment Flow:**
1. Client receives 402 Payment Required
2. Client confirms payment (auto or manual approval)
3. System creates escrow:
   - Approves USDC spending
   - Calls `createEscrow()` on AgentStaking contract
   - Locks payment until service completes
4. Client sends message with escrow proof
5. Service executes
6. Arbiter releases payment via `completeEscrow()`

**Code:**
```typescript
// Client creates escrow
const escrowResult = await createPaymentEscrow({
  clientWorkflowId,
  serviceAgentAddress: serviceWalletAddress,
  amount: 5.0, // USDC
  sessionId,
});

// Returns escrowId for tracking
console.log(escrowResult.escrowId);
```

### Service Agent Service (`src/features/service-agent/lib/service-agent-service.ts`)

**Dual Payment Support:**
- **Escrow Mode** (recommended): If `escrowId` provided, verifies escrow instead of direct transfer
- **Direct Transfer Mode** (testing): If no `escrowId`, executes direct USDC transfer

**Code:**
```typescript
await sendMessageToServiceAgent({
  serviceWorkflowId,
  message: "Process this request",
  clientWorkflowId,
  sessionId,
  paymentSignature, // EIP-712 signature
  escrowId, // Optional: use escrow instead of direct transfer
});
```

## Contract Functions

### Stake Management

**Deposit Stake:**
```solidity
function depositStake(uint256 amount) external
```
- Requires USDC approval first
- Updates agent's stake and sets `isActive = true`

**Request Withdrawal:**
```solidity
function requestWithdrawal() external
```
- Starts 7-day timelock
- Sets `isActive = false` (agent can't accept new jobs)

**Withdraw Stake:**
```solidity
function withdrawStake() external
```
- Must wait 7 days after `requestWithdrawal()`
- Returns staked USDC to agent

**Cancel Withdrawal:**
```solidity
function cancelWithdrawal() external
```
- Cancels withdrawal request
- Reactivates agent

### Escrow Management

**Create Escrow:**
```solidity
function createEscrow(
  address agent,
  uint256 amount,
  string calldata sessionId,
  bytes32 paymentId
) external returns (bytes32 escrowId)
```
- Client calls to lock payment
- Requires USDC approval first
- Locks equivalent amount from agent's stake
- Returns unique escrow ID

**Complete Escrow:**
```solidity
function completeEscrow(bytes32 escrowId) external
```
- Only arbiter can call
- Releases payment to service agent
- Unlocks agent's stake

**Refund Escrow:**
```solidity
function refundEscrow(bytes32 escrowId) external
```
- Arbiter can call anytime
- Client can call after 24-hour timeout
- Returns payment to client
- Unlocks agent's stake

### View Functions

**Check Stake Status:**
```solidity
function stakes(address agent) external view returns (
  uint256 amount,
  uint256 lockedInEscrow,
  uint256 withdrawalRequest,
  bool isActive
)
```

**Has Minimum Stake:**
```solidity
function hasMinimumStake(address agent) external view returns (bool)
```

**Get Escrow Details:**
```solidity
function getEscrow(bytes32 escrowId) external view returns (Escrow memory)
```

## Usage Examples

### Example 1: Service Agent Deposits Stake

```typescript
import { depositStake } from "@/lib/x402/staking-service";

// Service agent stakes 1 USDC
const result = await depositStake({
  workflowId: "service-agent-workflow-id",
  amount: 1.0,
});

if (result.success) {
  console.log("Staked!", result.transactionHash);
  console.log("Explorer:", result.explorerUrl);
}
```

### Example 2: Client Creates Escrow Payment

```typescript
import { createPaymentEscrow } from "@/lib/x402/staking-service";

// Client locks 5 USDC in escrow
const escrow = await createPaymentEscrow({
  clientWorkflowId: "client-workflow-id",
  serviceAgentAddress: "0x6104B38b42cD130094c12b408d6d2C65aB932D93",
  amount: 5.0,
  sessionId: "unique-session-id",
});

if (escrow.success) {
  console.log("Escrow ID:", escrow.escrowId);
  console.log("TX Hash:", escrow.transactionHash);
}
```

### Example 3: Check Agent Stake Status

```typescript
import { checkStakeStatus } from "@/lib/x402/staking-service";

const status = await checkStakeStatus("0x6104B38b42cD130094c12b408d6d2C65aB932D93");

console.log({
  hasMinimumStake: status.hasMinimumStake,
  stakeAmount: status.stakeAmount, // USDC
  lockedInEscrow: status.lockedInEscrow, // USDC
  availableStake: status.availableStake, // USDC
  isActive: status.isActive,
});
```

## Security Features

### 1. Replay Attack Prevention
- Each escrow requires unique `paymentId`
- Contract tracks used payment IDs in mapping

### 2. Timelock Protection
- 7-day withdrawal timelock prevents instant rug pulls
- Agent must wait before unstaking

### 3. Escrow Timeout
- 24-hour timeout allows client to refund if service doesn't complete
- Protects clients from non-responsive agents

### 4. Slashing Mechanism
- Arbiter can slash malicious agents
- All active escrows automatically refunded
- Slashed stake redistributed to treasury

## Transaction Flow

### Staking Flow
```
1. Service Agent: Approve USDC spending
   → USDC.approve(AgentStaking, amount)

2. Service Agent: Deposit stake
   → AgentStaking.depositStake(amount)

3. Contract: Mark agent as active
   → stakes[agent].isActive = true
```

### Escrow Payment Flow
```
1. Client: Approve USDC spending
   → USDC.approve(AgentStaking, amount)

2. Client: Create escrow
   → AgentStaking.createEscrow(agent, amount, sessionId, paymentId)

3. Contract: Lock payment + agent stake
   → stakes[agent].lockedInEscrow += amount

4. Service: Execute service

5. Arbiter: Complete escrow
   → AgentStaking.completeEscrow(escrowId)

6. Contract: Release payment to agent
   → USDC.transfer(agent, amount)
```

## Configuration Files

- **ABI & Config**: `/contracts/abi.ts`
- **Staking Service**: `/src/lib/x402/staking-service.ts`
- **Service Dialog**: `/src/features/executions/components/service-agent/dialog.tsx`
- **Payment Tools**: `/src/features/executions/components/client-agent/tools/payment.ts`
- **Service Logic**: `/src/features/service-agent/lib/service-agent-service.ts`

## Testing Checklist

- [ ] Service agent can deposit stake (0.1+ USDC)
- [ ] Stake transaction appears on Monad explorer
- [ ] Client can create escrow for payment
- [ ] Escrow locks both client payment and agent stake
- [ ] Service executes after escrow creation
- [ ] Arbiter can complete escrow to release payment
- [ ] Client can refund after 24-hour timeout
- [ ] Agent can request withdrawal and unstake after 7 days
- [ ] Workflow metadata updated with stake info

## Next Steps

1. **Arbiter Service**: Implement automated arbiter to complete/refund escrows based on service execution
2. **Stake Verification**: Add on-chain stake verification in service discovery
3. **Registry Integration**: Filter service agents by stake amount in registry
4. **Dashboard**: Add UI to view stake status, active escrows, and transaction history
5. **Notifications**: Alert users on stake/escrow events (deposit, complete, refund)

## Troubleshooting

### "Insufficient Stake" Error
- Ensure service agent has deposited minimum 0.1 USDC stake
- Check stake status with `checkStakeStatus()`

### "Out of Gas" Error
- Escrow creation requires ~400k gas
- Stake deposit requires ~300k gas
- Approval requires ~100k gas

### "Payment Already Used" Error
- Payment ID must be unique per escrow
- System auto-generates unique IDs with timestamp + sessionId

### Escrow Not Found
- Verify escrow was created on-chain
- Check transaction hash on Monad explorer
- Ensure correct escrow ID is used

## Links

- Contract: https://testnet.monadvision.com/address/0xD5aD35Ed366fD5374b6a179A6da644f90581838D
- USDC Token: https://testnet.monadvision.com/address/0x534b2f3A21130d7a60830c2Df862319e593943A3
- Monad Explorer: https://testnet.monadvision.com
- Monad Docs: https://docs.monad.xyz
