# Thirdweb x402 Integration Guide

## Overview
Integration of Thirdweb's x402 payment protocol for automated payment settlement on Monad blockchain.

---

## Environment Variables

Add to your `.env.local`:

```bash
# Thirdweb Configuration
THIRDWEB_SECRET_KEY=your_thirdweb_secret_key_here
```

### How to Get This:

1. **THIRDWEB_SECRET_KEY**:
   - Go to [thirdweb.com](https://thirdweb.com)
   - Create an account or sign in
   - Navigate to Settings → API Keys
   - Create a new secret key
   - Copy the secret key

**Note**: No centralized server wallet needed! Each service agent uses its own workflow wallet (stored in database) to receive payments. Each client agent uses its own workflow wallet to pay.

---

## Package Dependencies

Ensure these packages are installed:

```bash
npm install thirdweb
```

---

## Architecture

### Decentralized Peer-to-Peer Payments

**Key Insight**: No centralized server wallet! Payments flow directly from client agent's wallet to service agent's wallet.

- **Client Agent Wallet**: Stored in client workflow (`workflow.privateKey`, `workflow.address`)
- **Service Agent Wallet**: Stored in service workflow (`workflow.privateKey`, `workflow.address`)
- **Payment Flow**: Client wallet → Monad escrow → Service wallet

### Client Agent Flow
1. Client discovers services via `listRegistry` tool (database query)
2. Client sends message to service via `sendMessage` tool
3. If 402 returned, client generates payment signature with `confirmAndPay` tool
   - Signs with **client workflow's wallet** (retrieved from database)
4. Client retries with payment signature

### Service Agent Flow
1. Receives message with optional payment signature
2. Calls `settleX402Payment()` with service workflow ID
   - Thirdweb facilitator uses **service workflow's wallet** (retrieved from database)
3. Thirdweb verifies signature and creates escrow on Monad
4. Payment settles to **service workflow's wallet address**
5. If payment settled (status 200), execute service
6. If payment required (status 402), return payment challenge

---

## Payment Flow

```
┌─────────────────┐
│  Client Agent   │
│      Tool       │
└────────┬────────┘
         │ 1. sendMessage(workflowId, message)
         ▼
┌─────────────────┐
│ Service Agent   │
│    Service      │
└────────┬────────┘
         │ 2. Check session payment status
         ▼
┌─────────────────┐
│   Thirdweb      │
│  settlePayment  │
└────────┬────────┘
         │ 3. Verify signature, create escrow
         ▼
    ┌────┴────┐
    │ Status? │
    └────┬────┘
         │
    ┌────┴────────────────┐
    │                     │
    ▼                     ▼
┌────────┐          ┌──────────┐
│ 200 OK │          │ 402 Req  │
└───┬────┘          └────┬─────┘
    │                    │
    │ Payment settled    │ Return policy
    │ Execute service    │ to client
    ▼                    ▼
┌────────────┐      ┌──────────────┐
│ Return     │      │ Client signs │
│ Results    │      │ & retries    │
└────────────┘      └──────────────┘
```

---

## Key Files

### Thirdweb Facilitator
- **Location**: `src/lib/x402/thirdweb-facilitator.ts`
- **Exports**: `thirdwebX402Facilitator`, `settleX402Payment()`

### Service Agent Service
- **Location**: `src/features/service-agent/lib/service-agent-service.ts`
- **Uses**: `settleX402Payment()` for payment verification

### Client Agent Tools
- **Location**: `src/features/executions/components/client-agent/tools/`
- **Tools**:
  - `listRegistry` - Query database for services
  - `sendMessage` - Send message to service
  - `confirmAndPay` - Generate payment signature and retry

---

## Testing

### 1. Create Service Agent
```typescript
// In workflow editor
- Add "Service Agent" node
- Configure:
  - Service Name: "Test Service"
  - Payment Amount: 0.0001 (USDC)
  - x402 Payment Required: ✓
  - Register to Registry: ✓
```

### 2. Test from Agent Terminal
```bash
# Start dev server
npm run dev

# Navigate to /agent-terminal
# Ask: "list available services"
# AI should call listRegistry tool

# Ask: "use the Test Service to analyze my data"
# AI should call sendMessage tool
# Should receive 402 payment challenge

# Approve payment in dialog
# AI should call confirmAndPay tool
# Payment should settle via Thirdweb
# Service should execute and return results
```

---

## Monad Testnet Configuration

The integration uses Monad testnet for payment settlement:

- **Chain ID**: 10143
- **RPC**: https://rpc-testnet.monadinfra.com
- **Currency**: USDC
- **Network**: monadTestnet (from `thirdweb/chains`)

---

## Security Notes

1. **Secret Key Protection**:
   - Never commit `THIRDWEB_SECRET_KEY` to git
   - Use `.env.local` for local development
   - Use environment variables in production

2. **Workflow Wallet Security**:
   - Each workflow has its own encrypted wallet (`workflow.privateKey`)
   - Private keys stored encrypted in database using `encrypt()` function
   - Client agents use their wallet to pay
   - Service agents use their wallet to receive
   - **Truly decentralized** - no central payment authority

3. **Payment Flow Security**:
   - Client signs with their workflow's private key
   - Thirdweb verifies signature on-chain
   - Escrow created before service execution
   - Funds locked on Monad chain
   - Payment settles directly to service agent's wallet
   - No intermediary can intercept funds

---

## Troubleshooting

### Issue: "THIRDWEB_SECRET_KEY not set"
- **Fix**: Add `THIRDWEB_SECRET_KEY` to `.env.local`
- **Verify**: Restart dev server after adding

### Issue: "Invalid payment signature"
- **Cause**: Client workflow doesn't have a valid wallet configured
- **Fix**: Ensure client workflow has `privateKey` and `address` fields populated in database

### Issue: "Service workflow has no wallet address configured"
- **Cause**: Service agent workflow missing wallet configuration
- **Fix**: Ensure service workflow has both `privateKey` (encrypted) and `address` fields set

### Issue: "Payment settlement failed"
- **Cause**: Monad RPC connection issue
- **Fix**: Check network connectivity, verify Monad testnet is online

---

## Next Steps

1. **Production Deployment**:
   - Add environment variables to hosting platform
   - Use production Monad network (when available)
   - Set up wallet monitoring

2. **Enhanced Features**:
   - Payment history tracking
   - Refund mechanism
   - Dispute resolution
   - Slashing contract integration

3. **UI Improvements**:
   - Payment receipt display
   - Transaction history
   - Balance checking

---

*Last Updated: 2026-01-24*
