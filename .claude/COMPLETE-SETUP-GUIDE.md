# Complete Setup & Execution Guide

**📖 Step-by-step guide to create, test, and execute client-service agent workflows**

---

## 🔧 Part 1: Initial Setup

### Step 1: Environment Variables

Create or update `.env.local`:

```bash
# Required for AI agents
OPENROUTER_API_KEY=sk-or-v1-your-key-here

# Required for API calls from tools
NEXT_PUBLIC_APP_URL=http://localhost:3000

# Database (if not already set)
DATABASE_URL=postgresql://user:password@localhost:5432/shinrai
```

**Get OpenRouter API Key**:
1. Go to https://openrouter.ai/
2. Sign up / Log in
3. Create API key
4. Copy and paste into `.env.local`

---

### Step 2: Database Migration

Run these commands to update your database with messaging fields:

```bash
# Generate migration
npx prisma migrate dev --name add_messaging_fields

# Regenerate Prisma client
npx prisma generate

# Verify migration
npx prisma studio
# Check that sessionStore has new fields: clientWorkflowId, serviceWorkflowId, paymentRequired, etc.
```

**Verify Database Tables**:
- `sessionStore` - Should have payment-related fields
- `messageStore` - Should have messages JSON field
- `Workflow` - Should exist
- `AgentRegistry` - Should exist

---

### Step 3: Start Development Server

```bash
bun run dev
# or
npm run dev
```

Wait for server to start on http://localhost:3000

---

## 🎨 Part 2: Create Service Agent Workflow

### Step 1: Create Workflow

1. Navigate to http://localhost:3000
2. Go to Workflows page
3. Click **"Create New Workflow"** or **"+ New Workflow"**
4. Name it: `Data Analysis Service`

---

### Step 2: Add Service Agent Node

1. In the workflow editor, click **"Add Node"** or **"+"**
2. Select **"Service Agent"** from the list
3. The node appears in the editor

---

### Step 3: Configure Service Agent

Double-click the Service Agent node to open the configuration dialog:

```
┌─────────────────────────────────────────┐
│ Service Agent Configuration             │
├─────────────────────────────────────────┤
│ Variable Name: dataService              │
│ Service Name: Data Analysis Service     │
│ Service Description:                    │
│   Provides advanced data analysis and   │
│   reporting capabilities                │
│ Available Tools/APIs:                   │
│   analyze_data, generate_report,        │
│   create_visualization                  │
│                                         │
│ AI Model: deepseek/deepseek-chat-v3.1  │
│                                         │
│ [✓] x402 Payment Required               │
│     Payment Amount: 0.05 USDC           │
│                                         │
│ [✓] Register to Global Registry         │
│                                         │
│ System Prompt (optional):               │
│   You are a data analysis expert.       │
│   Provide detailed and accurate         │
│   analysis results.                     │
│                                         │
│ Max Agentic Steps: 5                    │
│ Max Tokens: 4096                        │
└─────────────────────────────────────────┘
```

Click **"Save Agent"**

---

### Step 4: Note the Workflow ID

After saving:
1. Look at the URL or workflow details
2. Copy the workflow ID (e.g., `clx...abc123`)
3. Save it - you'll need it later!

**Example**: `clxabc123def456ghi789`

---

### Step 5: Execute Once to Register

Service agents auto-register on first execution:

1. Click **"Execute"** or **"Run Workflow"** button
2. Wait for execution to complete
3. Service is now registered in the global registry!

**Verify Registration**:
```bash
curl http://localhost:3000/api/agent-registry

# Should show your service in the response
```

---

## 💬 Part 3: Create Client Agent Workflow

### Step 1: Create New Workflow

1. Go back to Workflows page
2. Click **"Create New Workflow"**
3. Name it: `Client Agent - Data Requester`

---

### Step 2: Add Client Agent Node

1. In the workflow editor, click **"Add Node"**
2. Select **"Client Agent"** from the list

---

### Step 3: Configure Client Agent

Double-click the Client Agent node:

```
┌─────────────────────────────────────────┐
│ Client Agent Configuration              │
├─────────────────────────────────────────┤
│ Variable Name: myAgent                  │
│                                         │
│ AI Model: deepseek/deepseek-chat-v3.1  │
│                                         │
│ Prompt / Task:                          │
│   Discover data analysis services.      │
│   Send a message to the service         │
│   requesting analysis of sales data.    │
│   If payment is required, explain the   │
│   cost to me and proceed if I approve.  │
│                                         │
│ [✓] Enable Service Agent Tools          │
│                                         │
│ System Prompt (optional):               │
│   You are a helpful assistant that      │
│   discovers and uses services.          │
│                                         │
│ Max Agentic Steps: 10                   │
│ Max Tokens: 4096                        │
└─────────────────────────────────────────┘
```

**Important**: Make sure **"Enable Service Agent Tools"** is checked!

Click **"Save Agent"**

---

### Step 4: Note Your Client Workflow ID

Same as before:
1. Copy the workflow ID
2. Save it for later

**Example**: `clxclient789xyz123`

---

## 🧪 Part 4: Test the System

### Test 1: List Registry (Discovery)

**Update Client Agent Prompt**:
```
Use the listRegistry tool to discover all available services.
Show me their names, descriptions, and pricing.
```

**Execute Workflow**:
1. Click "Execute"
2. Wait for completion
3. Check execution output

**Expected Output**:
```json
{
  "myAgent": {
    "agentResponse": {
      "text": "I found 1 service: Data Analysis Service costs 0.05 USDC..."
    }
  }
}
```

---

### Test 2: Send Message Without Payment

**Update Client Agent Prompt**:
```
Send a message to service workflow ID "clxabc123def456ghi789"
(replace with your actual service workflow ID)
asking for data analysis.
My workflow ID is "clxclient789xyz123"
(replace with your actual client workflow ID).
```

**Execute Workflow**:
1. Click "Execute"
2. AI will use `sendMessage` tool
3. Should receive 402 Payment Required

**Expected Output**:
```json
{
  "myAgent": {
    "agentResponse": {
      "text": "The service requires payment of 0.05 USDC. The policy details are: serviceName: Data Analysis Service, amount: 0.05, currency: USDC..."
    }
  }
}
```

---

### Test 3: Send Message With Payment

**Update Client Agent Prompt**:
```
I approve the payment of 0.05 USDC.

Use confirmAndPay to proceed with the payment and send this message:
"Please analyze the following sales data: Q1: $50k, Q2: $75k, Q3: $60k, Q4: $90k"

Session ID: [paste sessionId from previous execution output]
Service Workflow ID: clxabc123def456ghi789
My Workflow ID: clxclient789xyz123
```

**Execute Workflow**:
1. Click "Execute"
2. AI will use `confirmAndPay` tool
3. Payment signature generated
4. Service agent workflow triggered
5. Service processes request

**Expected Flow**:
```
1. Client generates payment signature
2. Message sent with X-PAYMENT header
3. Service agent workflow triggered
4. Service agent receives message
5. Service agent verifies payment
6. Service agent analyzes data
7. Service agent saves response
8. Service agent settles payment
```

---

### Test 4: Retrieve Message History

**Update Client Agent Prompt**:
```
Retrieve the conversation history for:
- Session ID: [paste sessionId from previous test]
- Service Workflow ID: clxabc123def456ghi789

Show me the full conversation.
```

**Execute Workflow**:
1. Click "Execute"
2. AI will use `getMessageHistory` tool

**Expected Output**:
```json
{
  "messages": [
    {
      "role": "client",
      "content": "Please analyze...",
      "timestamp": "2026-01-24T..."
    },
    {
      "role": "service",
      "content": "Analysis results: ...",
      "timestamp": "2026-01-24T..."
    }
  ]
}
```

---

## 🔍 Part 5: Direct API Testing

### Test API Directly (Without Workflow)

**1. List Registry**:
```bash
curl http://localhost:3000/api/agent-registry
```

**Expected Response**:
```json
{
  "success": true,
  "count": 1,
  "agents": [
    {
      "workflowId": "clxabc123...",
      "name": "Data Analysis Service",
      "paymentAmount": 0.05,
      "currency": "USDC"
    }
  ]
}
```

---

**2. Send Message (Get 402)**:
```bash
curl -X POST http://localhost:3000/api/service-agent/clxabc123def456ghi789/message \
  -H "Content-Type: application/json" \
  -d '{
    "message": "Test message",
    "clientWorkflowId": "clxclient789xyz123"
  }'
```

**Expected Response (402)**:
```json
{
  "success": false,
  "error": "Payment Required",
  "sessionId": "session_xyz789",
  "extensions": {
    "policy": {
      "serviceName": "Data Analysis Service",
      "amount": 0.05,
      "currency": "USDC"
    }
  }
}
```

---

**3. Send Message With Payment**:
```bash
curl -X POST http://localhost:3000/api/service-agent/clxabc123def456ghi789/message \
  -H "Content-Type: application/json" \
  -H "X-PAYMENT: 0x_PAYMENT_SIGNATURE_test123" \
  -d '{
    "sessionId": "session_xyz789",
    "message": "Analyze data",
    "clientWorkflowId": "clxclient789xyz123"
  }'
```

**Expected Response (200)**:
```json
{
  "success": true,
  "sessionId": "session_xyz789",
  "messageId": "msg_123",
  "paymentStatus": "paid",
  "executionTriggered": true
}
```

---

**4. Get Message History**:
```bash
curl "http://localhost:3000/api/service-agent/clxabc123def456ghi789/message?sessionId=session_xyz789"
```

**Expected Response**:
```json
{
  "success": true,
  "sessionId": "session_xyz789",
  "messages": [
    {
      "id": "msg_1",
      "role": "client",
      "content": "Test message",
      "timestamp": "2026-01-24T..."
    },
    {
      "id": "msg_2",
      "role": "system",
      "content": "Service agent workflow triggered...",
      "timestamp": "2026-01-24T..."
    }
  ]
}
```

---

## 🐛 Part 6: Debugging & Verification

### Check Database

**Open Prisma Studio**:
```bash
npx prisma studio
```

**Verify Data**:
1. Go to `sessionStore` table
   - Check for sessions with your workflow IDs
   - Verify `paymentStatus` field

2. Go to `messageStore` table
   - Check for message arrays
   - Verify timestamps

3. Go to `AgentRegistry` table
   - Verify service is registered
   - Check `workflowId` matches

4. Go to `Workflow` table
   - Verify both workflows exist
   - Check nodes contain SERVICE_AGENT_NODE / CLIENT_AGENT_NODE

---

### Check Logs

**Server Logs**:
Watch the terminal where `bun run dev` is running:

```
✓ Compiled successfully
POST /api/service-agent/clx.../message 402 in 124ms
POST /api/service-agent/clx.../message 200 in 456ms
Service agent workflow triggered. Execution ID: ...
```

---

### Check Execution History

In your application:
1. Go to Workflows page
2. Click on "Data Analysis Service" workflow
3. Click "Executions" tab
4. See execution history

Look for:
- Status: SUCCESS / FAILED
- Output contains service response
- Execution time

---

## 📊 Part 7: Complete End-to-End Flow

### Scenario: Client Requests Data Analysis

**Step 1: Client Agent Discovers Services**

Prompt:
```
Find all data analysis services in the registry.
```

Execution → Uses `listRegistry` → Returns service list

---

**Step 2: Client Agent Sends Message**

Prompt:
```
Send a message to service "clxabc123..." requesting analysis.
Use my workflow ID "clxclient789...".
```

Execution → Uses `sendMessage` → Gets 402 Payment Required

---

**Step 3: User Approves Payment**

Prompt:
```
I approve the 0.05 USDC payment.
Proceed with confirmAndPay using:
- Session: [sessionId from step 2]
- Service: clxabc123...
- Message: "Analyze Q1-Q4 sales data"
```

Execution → Uses `confirmAndPay` → Payment signed → Message sent

---

**Step 4: Service Agent Executes**

Automatically triggered via Inngest:
1. Service receives message via workflow trigger
2. Checks `paymentVerified: true` in context
3. Uses `verifyPayment` tool (optional verification)
4. Processes the analysis request
5. Uses `addMessageToSession` to save response
6. Uses `settlePayment` to claim funds

---

**Step 5: Client Retrieves Results**

Prompt:
```
Get message history for session [sessionId] from service clxabc123...
```

Execution → Uses `getMessageHistory` → Returns full conversation with service response

---

## ✅ Part 8: Success Checklist

- [ ] Database migrated with new fields
- [ ] Environment variables set
- [ ] Development server running
- [ ] Service Agent workflow created
- [ ] Service Agent registered to registry
- [ ] Client Agent workflow created with tools enabled
- [ ] Client can list registry
- [ ] Client can send message
- [ ] 402 Payment Required response works
- [ ] Payment confirmation works (with placeholder signature)
- [ ] Service Agent workflow triggered
- [ ] Service Agent receives message in context
- [ ] Message history persists in database
- [ ] Sessions tracked correctly

---

## 🎯 Part 9: Real-World Usage Pattern

### Create Multiple Service Agents

1. **Translation Service**:
   - Service Name: "AI Translator"
   - Tools: translate_text, detect_language
   - Payment: 0.01 USDC

2. **Image Analysis Service**:
   - Service Name: "Image Analyzer"
   - Tools: analyze_image, extract_text
   - Payment: 0.10 USDC

3. **Code Review Service**:
   - Service Name: "Code Reviewer"
   - Tools: review_code, suggest_improvements
   - Payment: 0.25 USDC

### Client Agent Discovers & Uses All

Single Client Agent prompt:
```
1. List all available services
2. Find the translation service
3. Send a message requesting translation of "Hello World" to Spanish
4. Approve any payment required
5. Retrieve and show me the translated text
```

The AI will autonomously:
- Discover services
- Select appropriate one
- Handle payment
- Get results

---

## 🚀 Next Steps

### Implement Real Payment

1. **Install x402 SDK** (when available):
   ```bash
   npm install @x402/evm
   ```

2. **Update Payment Signature Generation**:
   Edit `client-agent/tools/payment.ts`:
   - Replace placeholder with real EIP-712 signing
   - Use Privy or Thirdweb for wallet integration

3. **Update Payment Verification**:
   Edit `service-agent/tools/payment-verification.ts`:
   - Implement real signature verification
   - Call Monad facilitator API
   - Interact with slashing contract

4. **Deploy to Production**:
   ```bash
   # Set production env vars
   OPENROUTER_API_KEY=...
   NEXT_PUBLIC_APP_URL=https://your-domain.com

   # Deploy
   vercel deploy --prod
   ```

---

## 📚 Additional Resources

- **Messaging System Docs**: `.claude/messaging-system.md`
- **Quick Start**: `.claude/MESSAGING-QUICKSTART.md`
- **x402 Implementation**: `.claude/x402-implementation.md`
- **Full Implementation**: `.claude/implementation-summary.md`

---

**🎉 You're now ready to create and test client-service agent workflows with messaging and payment integration!**

*Guide Last Updated: 2026-01-24*
