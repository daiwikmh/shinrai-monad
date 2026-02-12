# x402-stacks Migration Changelog

Migration from Monad/EVM (EIP-712, viem, USDC, Solidity) to Stacks (x402-stacks V2, STX, Clarity).

## Files Deleted

| File | Reason |
|------|--------|
| `src/lib/x402/monad-chain.ts` | Monad chain definitions (viem `defineChain`) no longer needed |
| `src/lib/x402/usdc-transfer.ts` | ERC-20 USDC transfer via viem replaced by x402-stacks STX payments |
| `src/lib/x402/payment-signer.ts` | EIP-712 typed data signing replaced by Stacks transaction signing |
| `src/lib/x402/staking-service.ts` | AgentStaking Solidity contract interactions replaced by Clarity escrow |
| `contracts/abi.ts` | Monad AgentStaking ABI no longer needed |

## Files Created

| File | Purpose |
|------|---------|
| `contracts/agent-escrow.clar` | Clarity escrow contract (STX-based, create/complete/refund) |
| `src/lib/x402/stacks-payment.ts` | Core wrapper: wallet loading, verify, settle, re-exports from x402-stacks |
| `src/lib/x402/stacks-escrow.ts` | Clarity contract interaction (create/complete/refund/get escrow) |
| `src/lib/x402/index.ts` | Barrel export for all x402 Stacks functionality |

## Files Modified

### `src/features/workflows/server/router.ts`
- Replaced `Wallet.createRandom()` (ethers) with `generateKeypair('testnet')` (x402-stacks)
- New workflows get `ST...` addresses instead of `0x...` addresses
- Private key stored encrypted as before

### `src/features/service-agent/lib/service-agent-service.ts`
- Removed: `recoverTypedDataAddress` from viem, `monadtestnet` chain, `executeUSDCTransfer`
- 402 response now returns `paymentRequirements` (x402-stacks V2 `PaymentRequirementsV2`) instead of `policy`
- Payment verification: Parses base64-encoded `PaymentPayloadV2`, calls `verifyAndSettlePayment()` via facilitator
- Removed: Direct USDC transfer path, escrowId parameter
- Currency references changed from USDC to STX

### `src/app/api/service-agent/[workflowId]/route.ts`
- 402 response uses x402-stacks V2 format (`x402Version: 2`, `accepts: [PaymentRequirementsV2]`)
- `payment-required` header is base64-encoded V2 body
- Currency changed from USDC to STX
- Removed `WWW-Authenticate` header, replaced with `payment-required` header

### `src/features/executions/components/client-agent/tools/payment.ts`
- Replaced `createPaymentEscrow` + `generateX402PaymentSignature` with `X402PaymentClient.signPayment()`
- Input schema: `policy` renamed to `paymentRequirements` (V2 format)
- Payment is signed as a Stacks transaction and base64-encoded as `PaymentPayloadV2`
- Amount displayed in STX (converted from microSTX)

### `src/features/executions/components/service-agent/tools/payment-verification.ts`
- `verifyPaymentTool`: Uses x402-stacks facilitator `verifyPayment()` instead of placeholder EIP-712
- `settlePaymentTool`: Uses x402-stacks facilitator `settlePayment()` instead of placeholder
- `refundPaymentTool`: Marks DB as refunded (unsigned Stacks txs expire naturally)
- All tools use `PaymentRequirementsV2` and `PaymentPayloadV2` types

### `src/features/executions/components/service-agent/executor.ts`
- Removed entire staking block (depositStake import and execution)
- Removed `requireStake` and `stakeAmount` from `ServiceAgentData` type
- Updated comments from Monad/EIP-712 to Stacks/x402-stacks
- Payment status display uses STX instead of USDC

### `src/features/executions/components/client-agent/executor.ts`
- System prompt updated: "Stacks blockchain" instead of generic x402
- Payment examples use `paymentRequirements` instead of `policy`
- Amount references use STX instead of dollar amounts

### `src/features/executions/components/client-agent/tools/messaging.ts`
- `result.policy` changed to `result.paymentRequirements`
- Return field: `policy` renamed to `paymentRequirements`

### `src/app/api/agent-terminal/chat/route.ts`
- `ChatRequest.policy` renamed to `ChatRequest.paymentRequirements` (type: `PaymentRequirementsV2`)
- Payment confirmation validates `paymentRequirements.extra.workflowId/sessionId`
- Payment tool called with `paymentRequirements` instead of `policy`
- Payment detection checks for `paymentRequirements` in tool results

### `src/features/agent-terminal/components/agent-terminal.tsx`
- `PaymentPolicy` type renamed to `PaymentRequirements` with V2 fields
- `paymentPolicy` prop/state renamed to `paymentRequirements`
- Amount display converts microSTX to STX
- `pendingPayment.policy` renamed to `pendingPayment.paymentRequirements`

### `src/features/agent-terminal/components/payment-approval-dialog.tsx`
- Props: `policy` renamed to `paymentRequirements`
- Labels updated: "Stacks Testnet", "STX", "Stacks Address"
- Amount displayed as STX (converted from microSTX)
- Security notice references x402-stacks protocol

## Key Protocol Changes

| Aspect | Before (Monad/EVM) | After (Stacks) |
|--------|-------------------|----------------|
| Chain | Monad Testnet (10143) | Stacks Testnet |
| Currency | USDC (ERC-20) | STX (native) |
| Signing | EIP-712 typed data | Stacks transaction signing |
| Verification | `recoverTypedDataAddress` (viem) | x402-stacks facilitator |
| Settlement | Direct USDC transfer or escrow | Facilitator broadcasts Stacks tx |
| Wallet Format | `0x...` (Ethereum) | `ST...` (Stacks testnet) |
| 402 Format | Custom `policy` object | x402 V2 `PaymentRequirementsV2` |
| Payment Header | `x-payment` / `X-PAYMENT` | `payment-signature` / `payment-required` |
| Staking | AgentStaking Solidity contract | Removed (not needed) |
| Escrow | Solidity `createEscrow` | Clarity `agent-escrow.clar` |
