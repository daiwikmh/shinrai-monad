# AI Agent Terminal - User Guide

## Overview

The AI Agent Terminal is a Claude-like chat interface that allows users to interact with the Shinrai client agent system. It provides a conversational way to discover service agents, request services, and handle x402 payment flows without needing to create workflows manually.

**Location:** `/agent-terminal`

---

## Features

### 1. Conversational AI Interface
- Claude-style chat interface with message bubbles
- Real-time streaming responses
- Thinking indicators during agent processing
- Tool call visualization
- Session persistence

### 2. Service Agent Discovery
Users can naturally ask the agent to find services:
```
"List all available service agents"
"Find a data analysis service"
"Show me services that can help with image processing"
```

The agent uses the `listRegistry` tool to query the agent registry.

### 3. Service Requests
Users can request services through natural language:
```
"Use the data analysis service to analyze my dataset"
"Request the image processing service to resize an image"
```

The agent uses the `sendMessage` tool to communicate with service agents.

### 4. x402 Payment Flow
When a service requires payment, the terminal:

1. **Receives 402 Response**: Service agent returns payment required
2. **Shows Payment Dialog**: Beautiful modal with payment details:
   - Service name and description
   - Payment amount and currency
   - Payment address
   - Chain information
   - Security notices
3. **User Approval**: User clicks "Approve Payment" or "Cancel"
4. **Payment Execution**: If approved, uses `confirmAndPay` tool
5. **Service Delivery**: Service executes and returns results

**Example Flow:**
```
User: "Use the premium data analysis service"
Agent: "I found the service. Let me request it for you..."
[402 Payment Required]
Agent: "The service requires payment of 0.05 USDC. Would you like to approve this payment?"
[Payment Dialog Opens]
User: [Clicks "Approve Payment"]
Agent: "Payment confirmed! Here are your results..."
```

### 5. Session Management
- Automatic session creation
- Conversation history persistence
- Session ID display
- Context retention across messages

---

## Architecture

### Frontend Components

**Location:** `src/features/agent-terminal/components/`

#### `agent-terminal.tsx`
Main terminal component with:
- Message state management
- Chat input and send functionality
- Message history display
- Loading states
- Payment approval flow

#### `payment-approval-dialog.tsx`
Payment approval UI with:
- Service information display
- Payment amount and currency
- Security notices
- Approve/Cancel actions

### Backend API

**Location:** `src/app/api/agent-terminal/chat/route.ts`

**Endpoint:** `POST /api/agent-terminal/chat`

**Request:**
```json
{
  "message": "List available services",
  "sessionId": "optional-session-id",
  "confirmPayment": false,
  "policy": null
}
```

**Response (Normal):**
```json
{
  "success": true,
  "messageId": "1234567890",
  "sessionId": "session-abc123",
  "response": "Here are the available services...",
  "toolCalls": [
    {
      "id": "tool-1",
      "name": "listRegistry",
      "args": {},
      "result": { "agents": [...] },
      "status": "success"
    }
  ]
}
```

**Response (Payment Required):**
```json
{
  "success": false,
  "paymentRequired": true,
  "messageId": "1234567890",
  "sessionId": "session-abc123",
  "policy": {
    "serviceName": "Premium Data Service",
    "amount": 0.05,
    "currency": "USDC",
    "chain": "monad",
    "paymentAddress": "0x...",
    "workflowId": "workflow-123"
  }
}
```

### Integration with Client Agent Tools

The terminal uses the existing client agent tools:

1. **`listRegistry`**: Discovers available service agents
   - Queries `/api/agent-registry`
   - Filters by search terms
   - Returns agent list with pricing

2. **`sendMessage`**: Sends requests to service agents
   - Posts to `/api/service-agent/{workflowId}/message`
   - Handles session management
   - Detects 402 payment responses

3. **`confirmAndPay`**: Processes payment approval
   - Generates payment signature (TODO: EIP-712)
   - Retries service request with X-PAYMENT header
   - Returns service results

4. **`getMessageHistory`**: Retrieves conversation history
   - Fetches past messages from session
   - Provides context for ongoing conversations

5. **`verifyPaymentStatus`**: Checks payment state
   - Queries session payment status
   - Shows pending/paid/settled states

---

## Database Schema

The terminal uses existing Prisma models:

### `sessionStore`
```prisma
model sessionStore {
  id                String  @id @default(cuid())
  clientWorkflowId  String  // Set to "agent-terminal"
  serviceWorkflowId String  // Set to "agent-terminal"
  paymentStatus     String  // pending, paid, settled
  createdAt         DateTime
  updatedAt         DateTime
}
```

### `messageStore`
```prisma
model messageStore {
  id        String @id @default(cuid())
  sessionId String @unique
  messages  Json   // Array of message objects
}
```

**Message Format:**
```json
{
  "role": "user|assistant|system",
  "content": "Message text",
  "timestamp": "2026-01-24T10:30:00Z",
  "toolCalls": [...],
  "paymentRequired": false
}
```

---

## User Experience Flow

### Discovery Flow
```
1. User: "Show me all available services"
2. Agent: [Uses listRegistry tool]
3. Agent: "I found 5 services:
   - Data Analysis Service (0.05 USDC)
   - Image Processing (Free)
   - ..."
```

### Free Service Flow
```
1. User: "Use the free image processing service"
2. Agent: [Uses sendMessage tool]
3. Agent: "Service completed! Here are your results..."
```

### Paid Service Flow
```
1. User: "Use the premium data analysis service"
2. Agent: [Uses sendMessage tool]
3. [Receives 402 Payment Required]
4. Agent: "This service costs 0.05 USDC. Approve payment?"
5. [Payment dialog opens]
6. User: [Clicks "Approve Payment"]
7. Agent: [Uses confirmAndPay tool with userApproved: true]
8. Agent: "Payment confirmed! Processing your request..."
9. Agent: "Service completed! Here are your results..."
```

---

## UI Components

### Message Types

**System Message** (Welcome message)
- Muted background
- Bot avatar
- Introductory text

**User Message**
- Primary color background
- Right-aligned
- User avatar

**Assistant Message**
- Left-aligned
- Bot avatar
- Can include:
  - Text content
  - Tool call displays
  - Payment badges
  - Status indicators

### Payment Dialog

**Header:**
- Payment Required title
- Credit card icon

**Content:**
- Service name and description
- Amount with currency badge
- Chain information
- Payment address (monospaced)
- Security notice (escrow protection)
- Warning notice (simulation mode)

**Footer:**
- Cancel button (outline)
- Approve Payment button (primary)

---

## Security Features

### Current Implementation
- User authentication required
- Session-based conversation tracking
- Payment approval confirmation
- Payment amount display before approval

### TODO
- EIP-712 signature generation
- Real payment signature verification
- Monad blockchain integration
- Escrow contract interaction
- Slashing protection

---

## Example Interactions

### Example 1: Service Discovery
```
User: What services are available?

Agent: Let me check the registry for you.
[Uses listRegistry tool]

Agent: I found 3 available services:

1. **Premium Data Analysis Service**
   - Cost: 0.05 USDC
   - Services: analyze_data, generate_report

2. **Image Processing Service**
   - Cost: Free
   - Services: resize, compress, format_convert

3. **Crypto Market Analytics**
   - Cost: 0.1 USDC
   - Services: price_analysis, trend_prediction

Which service would you like to use?
```

### Example 2: Free Service Request
```
User: Use the image processing service to resize an image

Agent: Let me send your request to the Image Processing Service.
[Uses sendMessage tool]

Agent: ✓ Service completed successfully!

Results:
- Original size: 2048x1536
- Resized to: 1024x768
- Format: PNG
- File saved to: /output/resized_image.png
```

### Example 3: Paid Service with Payment
```
User: Analyze my crypto portfolio

Agent: Let me find a service that can help with that.
[Uses listRegistry with search="crypto"]

Agent: I found the Crypto Market Analytics service. Let me request an analysis.
[Uses sendMessage tool]
[Receives 402 Payment Required]

Agent: The Crypto Market Analytics service requires payment of 0.1 USDC to proceed.

Would you like to approve this payment?

[Payment Dialog Opens]
User: [Clicks "Approve Payment"]

Agent: Payment confirmed! Analyzing your portfolio...
[Uses confirmAndPay tool]

Agent: ✓ Analysis complete!

**Portfolio Analysis Results:**
- Total Value: $12,450
- Top Performer: BTC (+15% this month)
- Recommendation: Consider diversifying into ETH
- Risk Score: Medium (6/10)
```

---

## Development Notes

### Adding New Tools

To extend the terminal's capabilities, add tools to the client agent:

**Location:** `src/features/executions/components/client-agent/tools/`

**Example:**
```typescript
import { tool } from "ai";
import { z } from "zod";

export const myNewTool = tool({
  description: "Description for the AI to understand when to use this tool",
  inputSchema: z.object({
    param1: z.string().describe("What this parameter is for"),
    param2: z.number().optional().describe("Optional parameter"),
  }),
  execute: async ({ param1, param2 }) => {
    // Tool implementation
    return {
      success: true,
      result: "Tool output",
    };
  },
});
```

Then add to `allClientAgentTools` in `tools/index.ts`.

### Customizing the UI

The terminal UI uses Tailwind CSS and Radix UI components. Customize:

**Colors:** Modify in `agent-terminal.tsx`
**Layout:** Adjust the flex/grid layouts
**Message Styling:** Update `MessageBubble` component
**Payment Dialog:** Modify `payment-approval-dialog.tsx`

---

## Troubleshooting

### Messages not sending
- Check OPENROUTER_API_KEY is set in environment
- Verify user is authenticated
- Check browser console for errors

### Payment dialog not appearing
- Ensure service has `paymentRequired: true`
- Verify 402 response is being caught
- Check `sendMessage` tool result has `paymentRequired` field

### Session not persisting
- Verify database connection
- Check `sessionStore` and `messageStore` tables exist
- Ensure sessionId is being passed correctly

---

## Next Steps

### High Priority
1. **EIP-712 Signature Implementation**
   - Generate typed data for payments
   - Integrate wallet (Privy/Thirdweb)
   - Sign payment transactions

2. **Real Payment Verification**
   - Verify signatures on backend
   - Create escrow on Monad
   - Settlement after service completion

3. **Enhanced UI**
   - Streaming responses
   - Markdown rendering in messages
   - Code syntax highlighting
   - File upload support

### Medium Priority
4. **Advanced Features**
   - Multi-service orchestration
   - Workflow creation from chat
   - Service comparison
   - Payment history

5. **Analytics**
   - Usage tracking
   - Popular services
   - Cost analytics

---

## API Reference

### POST /api/agent-terminal/chat

**Authentication:** Required (session cookie)

**Request Body:**
| Field | Type | Required | Description |
|-------|------|----------|-------------|
| message | string | Yes | User's message |
| sessionId | string | No | Session ID for continuation |
| confirmPayment | boolean | No | Whether user confirmed payment |
| policy | object | No | Payment policy from 402 response |

**Response Fields:**
| Field | Type | Description |
|-------|------|-------------|
| success | boolean | Operation success |
| messageId | string | Unique message ID |
| sessionId | string | Session ID |
| response | string | Agent's response text |
| toolCalls | array | List of tool executions |
| paymentRequired | boolean | If payment is needed |
| policy | object | Payment policy details |

---

## Related Documentation

- [X402 Implementation](./x402-implementation.md)
- [Service Agent Usage](./service-agent-usage.md)
- [Implementation Summary](./implementation-summary.md)

---

*Last Updated: 2026-01-24*
*Feature Status: ✅ Core Implementation Complete*
