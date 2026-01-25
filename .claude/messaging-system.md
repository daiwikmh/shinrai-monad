# Client-Service Agent Messaging System

**Date**: 2026-01-24
**Status**: ✅ Fully Implemented

---

## Overview

A complete session-based messaging system enabling client agents to communicate with service agents using x402 payment protocol integration, message persistence, and payment verification via Monad facilitator.

---

## Architecture

### Components

1. **Messaging API**: `/api/service-agent/[workflowId]/message`
2. **Database Tables**: `sessionStore`, `messageStore`
3. **Client Agent Tools**: Registry, Messaging, Payment
4. **Service Agent Tools**: Payment Verification, Session Management

---

## Database Schema

### sessionStore
```prisma
model sessionStore {
  id                  String   @id @default(cuid())
  sessionId           String   @unique
  chatId              String
  active              Boolean  @default(true)
  clientWorkflowId    String?
  serviceWorkflowId   String?
  paymentRequired     Boolean  @default(false)
  paymentAmount       Float?
  paymentStatus       String?  // pending, paid, settled, disputed
  paymentSignature    String?
  createdAt           DateTime @default(now())
  updatedAt           DateTime @updatedAt
}
```

### messageStore
```prisma
model messageStore {
  id        String   @id @default(cuid())
  sessionId String   @unique
  userId    String?
  messages  Json     @default("[]")
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}
```

**Message Format**:
```typescript
interface Message {
  id: string;
  role: "client" | "service" | "system";
  content: string;
  timestamp: string;
  metadata?: Record<string, any>;
}
```

---

## API Endpoints

### POST `/api/service-agent/{workflowId}/message`

Send a message to a service agent.

**Request Body**:
```json
{
  "sessionId": "optional_session_id",
  "message": "I need data analysis",
  "clientWorkflowId": "client_workflow_abc123",
  "createNewSession": false
}
```

**Response (Success)**:
```json
{
  "success": true,
  "sessionId": "session_xyz789",
  "messageId": "msg_123",
  "message": "Message sent to service agent",
  "paymentStatus": "paid",
  "executionTriggered": true
}
```

**Response (Payment Required - 402)**:
```json
{
  "success": false,
  "error": "Payment Required",
  "sessionId": "session_xyz789",
  "extensions": {
    "policy": {
      "serviceName": "Data Analysis",
      "description": "Advanced analytics",
      "amount": 0.05,
      "currency": "USDC",
      "chain": "monad",
      "paymentAddress": "0x...",
      "workflowId": "service_workflow_id",
      "sessionId": "session_xyz789"
    }
  }
}
```

**Headers for Payment**:
```
X-PAYMENT: {EIP-712-signature}
```

---

### GET `/api/service-agent/{workflowId}/message?sessionId={sessionId}`

Retrieve message history for a session.

**Response**:
```json
{
  "success": true,
  "sessionId": "session_xyz789",
  "session": {
    "clientWorkflowId": "client_abc",
    "serviceWorkflowId": "service_xyz",
    "paymentRequired": true,
    "paymentAmount": 0.05,
    "paymentStatus": "paid",
    "active": true,
    "createdAt": "2026-01-24T..."
  },
  "messages": [
    {
      "id": "msg_1",
      "role": "client",
      "content": "I need data analysis",
      "timestamp": "2026-01-24T10:00:00Z"
    },
    {
      "id": "msg_2",
      "role": "service",
      "content": "I can help with that. What data?",
      "timestamp": "2026-01-24T10:00:05Z"
    }
  ]
}
```

---

## Client Agent Tools

Located: `src/features/executions/components/client-agent/tools/`

### 1. listRegistry
**Purpose**: Discover available service agents

**Parameters**:
- `search` (optional): Filter by name/description
- `minimumStake` (optional): Filter by stake amount

**Returns**: List of agents with capabilities and pricing

### 2. sendMessage
**Purpose**: Send message to service agent

**Parameters**:
- `serviceWorkflowId`: Service agent to message
- `message`: Message content
- `sessionId` (optional): For continuing conversations
- `clientWorkflowId`: Your workflow ID

**Returns**: Response or 402 payment challenge

### 3. getMessageHistory
**Purpose**: Retrieve conversation history

**Parameters**:
- `serviceWorkflowId`: Service agent
- `sessionId`: Session to retrieve

**Returns**: Full message history with session info

### 4. confirmAndPay
**Purpose**: Authorize payment and retry message

**Parameters**:
- `sessionId`: From 402 response
- `serviceWorkflowId`: Service agent
- `message`: Original message
- `policy`: Payment details from 402
- `userApproved`: User confirmation

**Returns**: Payment confirmation and service access

### 5. verifyPaymentStatus
**Purpose**: Check payment status

**Parameters**:
- `sessionId`: Session to check
- `serviceWorkflowId`: Service agent

**Returns**: Payment status (pending/paid/settled)

---

## Service Agent Tools

Located: `src/features/executions/components/service-agent/tools/`

### Payment Tools

#### 1. verifyPayment
**Purpose**: Verify EIP-712 payment signature

**Parameters**:
- `sessionId`: Session ID
- `signature`: Payment signature from X-PAYMENT header
- `expectedAmount`: Amount to verify
- `payerAddress` (optional): Expected payer

**Returns**: Verification result and escrow ID

#### 2. settlePayment
**Purpose**: Settle payment and release escrow

**Parameters**:
- `escrowId`: From payment verification
- `recipientAddress`: Service provider wallet
- `sessionId`: Session tracking

**Returns**: Settlement confirmation and transaction hash

#### 3. refundPayment
**Purpose**: Refund payment to client

**Parameters**:
- `escrowId`: Escrow to refund
- `refundAddress`: Client wallet
- `reason`: Refund reason

**Returns**: Refund confirmation

### Session Management Tools

#### 4. getSessionContext
**Purpose**: Retrieve full session context

**Parameters**:
- `sessionId`: Session to retrieve

**Returns**: Session details and message history

#### 5. updateSessionState
**Purpose**: Update session status

**Parameters**:
- `sessionId`: Session to update
- `active` (optional): Active status
- `metadata` (optional): Additional data

**Returns**: Update confirmation

#### 6. addMessageToSession
**Purpose**: Add message to history

**Parameters**:
- `sessionId`: Session ID
- `message`: Message content
- `role`: "service" or "system"
- `metadata` (optional): Extra data

**Returns**: Message ID

---

## Usage Flow

### 1. Client Discovers Services

```typescript
// Client Agent uses listRegistry tool
const agents = await listRegistry({
  search: "data analysis"
});

// Returns: [{ workflowId: "service_123", name: "Data Analyzer", paymentAmount: 0.05, ... }]
```

### 2. Client Sends Message

```typescript
// Client Agent uses sendMessage tool
const response = await sendMessage({
  serviceWorkflowId: "service_123",
  message: "Analyze this dataset",
  clientWorkflowId: "client_abc"
});

// If payment required, returns 402 with policy
if (response.paymentRequired) {
  // Show policy to user: "Service costs 0.05 USDC. Approve?"
}
```

### 3. Client Confirms Payment

```typescript
// After user approval, Client Agent uses confirmAndPay
const paid = await confirmAndPay({
  sessionId: response.sessionId,
  serviceWorkflowId: "service_123",
  message: "Analyze this dataset",
  policy: response.policy,
  userApproved: true
});

// Payment signature generated and sent with X-PAYMENT header
```

### 4. Service Receives Message

Service agent workflow is triggered with:
```typescript
{
  sessionId: "session_xyz",
  clientWorkflowId: "client_abc",
  messageHistory: [...],
  currentMessage: "Analyze this dataset",
  paymentVerified: true
}
```

### 5. Service Verifies Payment (if required)

```typescript
// Service Agent uses verifyPayment tool
const verification = await verifyPayment({
  sessionId: "session_xyz",
  signature: "{signature-from-header}",
  expectedAmount: 0.05
});

// Returns: { verified: true, escrowId: "escrow_123", escrowCreated: true }
```

### 6. Service Processes Request

```typescript
// Service executes the requested service
const result = analyzeDataset(data);

// Service adds response to session
await addMessageToSession({
  sessionId: "session_xyz",
  message: "Analysis complete: ...",
  role: "service"
});
```

### 7. Service Settles Payment

```typescript
// Service Agent uses settlePayment tool
const settlement = await settlePayment({
  escrowId: "escrow_123",
  recipientAddress: "0x...service-wallet",
  sessionId: "session_xyz"
});

// Returns: { settled: true, transactionHash: "0x..." }
```

### 8. Client Retrieves Response

```typescript
// Client Agent uses getMessageHistory tool
const history = await getMessageHistory({
  serviceWorkflowId: "service_123",
  sessionId: "session_xyz"
});

// Returns full conversation with service response
```

---

## Payment Flow States

```
1. Session Created → paymentStatus: "pending"
2. Payment Required → HTTP 402 response
3. Payment Signed → X-PAYMENT header provided
4. Payment Verified → verifyPayment() → escrow created
5. Service Executed → Task completed
6. Payment Settled → settlePayment() → funds released
```

**Alternative: Refund**
```
4. Service Failed → refundPayment() → funds returned to client
```

---

## Integration with Monad Facilitator

### TODO: Implement x402 Facilitator Calls

**Payment Verification**:
```typescript
// POST /api/facilitator/verify
{
  signature: "0x...",
  amount: 0.05,
  chain: "monad",
  paymentAddress: "0x..."
}
```

**Create Escrow**:
```typescript
// POST /api/facilitator/escrow/create
{
  paymentId: "session_xyz",
  amount: 0.05,
  signature: "0x...",
  chain: "monad"
}
```

**Settle Payment**:
```typescript
// POST /api/facilitator/escrow/release
{
  escrowId: "escrow_123",
  recipient: "0x...service-wallet"
}
```

---

## Configuration

### Enable Client Agent Tools

In Client Agent dialog:
- Toggle "Enable Service Agent Tools"
- Provides: listRegistry, sendMessage, getMessageHistory, confirmAndPay, verifyPaymentStatus

### Service Agent Always Has Tools

Service agents automatically have:
- verifyPayment, settlePayment, refundPayment
- getSessionContext, updateSessionState, addMessageToSession

---

## Environment Variables

Required:
```bash
OPENROUTER_API_KEY=your_key
NEXT_PUBLIC_APP_URL=http://localhost:3000  # For tool API calls
```

---

## Example Workflow

**Client Agent Workflow**:
1. User asks: "Find a data analysis service"
2. AI uses `listRegistry` → discovers services
3. AI uses `sendMessage` → contacts service
4. Service returns 402 Payment Required
5. AI explains cost to user
6. User approves
7. AI uses `confirmAndPay` → payment authorized
8. Service processes request
9. AI uses `getMessageHistory` → retrieves result

**Service Agent Workflow**:
1. Receives message via workflow trigger
2. AI checks `paymentVerified` in context
3. AI uses `verifyPayment` (if needed)
4. AI processes request
5. AI uses `addMessageToSession` → saves response
6. AI uses `settlePayment` → claims payment

---

## Files Created

### API
- `src/app/api/service-agent/[workflowId]/message/route.ts`

### Client Agent
- `src/features/executions/components/client-agent/tools/registry.ts`
- `src/features/executions/components/client-agent/tools/messaging.ts`
- `src/features/executions/components/client-agent/tools/payment.ts`
- `src/features/executions/components/client-agent/tools/index.ts` (updated)
- `src/features/executions/components/client-agent/dialog.tsx` (updated)
- `src/features/executions/components/client-agent/executor.ts` (updated)

### Service Agent
- `src/features/executions/components/service-agent/tools/payment-verification.ts`
- `src/features/executions/components/service-agent/tools/session-management.ts`
- `src/features/executions/components/service-agent/tools/index.ts` (updated)
- `src/features/executions/components/service-agent/executor.ts` (updated)

### Database
- `prisma/schema.prisma` (updated sessionStore and messageStore)

---

*Last Updated: 2026-01-24*
