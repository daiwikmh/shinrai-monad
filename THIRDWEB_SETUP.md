# Thirdweb x402 Setup Guide

## Overview

We're using Thirdweb's x402 facilitator for **payment verification, settlement, and gasless transactions** on Monad testnet.

## Architecture

```
CLIENT AGENT (Payer)
├── Workflow with wallet
├── Signs payment with EIP-712
└── Thirdweb Facilitator uses CLIENT's wallet to execute payment
         ↓
    Thirdweb x402 Settlement
    - Verifies signature
    - Executes on-chain transfer (gasless via EIP-7702)
    - Handles token approvals
         ↓
SERVICE AGENT (Receiver)
├── Workflow with wallet
└── Receives payment at their address
```

## Setup Steps

### 1. Get Thirdweb Secret Key

1. Go to https://thirdweb.com/dashboard
2. Sign in or create account
3. Navigate to **Settings** → **API Keys**
4. Create a new secret key
5. Copy the secret key

### 2. Add to Environment

Add to your `.env.local`:

```bash
THIRDWEB_SECRET_KEY=your_secret_key_here
```

### 3. How It Works

**In our implementation:**

```typescript
// CLIENT workflow's address is used as "serverWalletAddress"
const thirdwebFacilitator = facilitator({
  client,
  serverWalletAddress: clientWorkflow.address, // ✅ CLIENT's wallet (payer)
  waitUntil: "confirmed",
});

// Settle payment from CLIENT to SERVICE
await settlePayment({
  paymentData: paymentSignature,  // EIP-712 signature from client
  payTo: serviceWorkflow.address, // SERVICE agent receives payment
  network: monadTestnetChain,     // Monad testnet
  price: "$0.01",
  facilitator: thirdwebFacilitator,
});
```

**Thirdweb handles:**
- ✅ Signature verification
- ✅ On-chain transaction execution
- ✅ Gasless transactions (EIP-7702)
- ✅ Token approvals (ERC-2612 permit or ERC-3009)
- ✅ Transaction confirmation

## Payment Flow

1. **Client Agent** requests service
2. **Service Agent** returns 402 Payment Required
3. **Client Agent** signs EIP-712 payment authorization
4. **Thirdweb Facilitator**:
   - Verifies signature
   - Executes USDC transfer from client → service
   - Uses gasless transaction (client doesn't pay gas!)
5. **Service Agent** executes service after payment confirmed

## Token Support

Thirdweb x402 supports:
- ERC-2612 permit (most ERC20 tokens)
- ERC-3009 sign with authorization (USDC on all chains)

On Monad testnet, you'll need USDC that supports one of these standards.

## Environment Variables

```bash
# Required
THIRDWEB_SECRET_KEY=sk_...

# Optional - for testing
MONAD_USDC_ADDRESS=0x... # USDC contract on Monad testnet
```

## Testing

Once configured, test the payment flow:

```typescript
// Query supported payment methods
const methods = await getMonadPaymentMethods(clientWorkflow.address);
console.log("Supported on Monad:", methods);
```

## Troubleshooting

### "THIRDWEB_SECRET_KEY is not set"
→ Add your secret key to `.env.local`

### "Payment settlement failed"
→ Check if USDC contract supports ERC-2612 or ERC-3009
→ Verify client wallet has sufficient USDC balance

### "Network not supported"
→ Monad testnet must be added to Thirdweb's supported chains
→ May need to contact Thirdweb support for custom chain support

## Resources

- [Thirdweb x402 Docs](https://portal.thirdweb.com/x402)
- [Thirdweb Dashboard](https://thirdweb.com/dashboard)
- [Monad Docs](https://docs.monad.xyz)
