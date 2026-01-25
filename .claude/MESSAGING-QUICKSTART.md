# Messaging System Quick Start

**⚡ Get started with Client-Service Agent messaging in 5 minutes**

---

## 🚀 Quick Setup

### Step 1: Run Database Migration

```bash
npx prisma migrate dev --name add_messaging_fields
npx prisma generate
```

This adds the messaging fields to your database.

---

## 📝 Create a Service Agent

### 1. Open Workflow Editor
- Create new workflow
- Add "Service Agent" node

### 2. Configure Service Agent
```
Service Name: Data Analyzer
Service Description: Provides data analysis services
Service Tools: analyze_data, generate_report
Payment Required: ✓ (toggle ON)
Payment Amount: 0.05 USDC
Register to Registry: ✓ (toggle ON)
```

### 3. Save Workflow
- Note the workflow ID (e.g., `service_xyz123`)
- Service auto-registers on first execution

---

## 💬 Create a Client Agent

### 1. Open Workflow Editor
- Create new workflow
- Add "Client Agent" node

### 2. Configure Client Agent
```
Variable Name: myAgent
Prompt: "Find a data analysis service and request analysis"
Enable Service Agent Tools: ✓ (toggle ON)
Model: deepseek/deepseek-chat-v3.1
```

### 3. Add Prompt Example
```
Discover data analysis services using listRegistry.
Send a message to the service requesting data analysis.
If payment is required, explain the cost and proceed with payment.
```

---

## 🔄 Usage Examples

### Example 1: Discovery

**Client Agent Prompt**:
```
Use listRegistry to find all available data analysis services.
Show me their names and pricing.
```

**AI Will**:
1. Call `listRegistry({ search: "data" })`
2. Return list of services with pricing

---

### Example 2: Messaging

**Client Agent Prompt**:
```
Send a message to service workflow ID "service_xyz123"
asking for dataset analysis. My workflow ID is "client_abc456".
```

**AI Will**:
1. Call `sendMessage({...})`
2. If 402 response → explain payment required
3. Wait for user approval

---

### Example 3: Payment & Service

**Client Agent Prompt (with payment approval)**:
```
The user approves the 0.05 USDC payment.
Proceed with payment and request the service.
```

**AI Will**:
1. Call `confirmAndPay({..., userApproved: true})`
2. Payment signature generated
3. Message sent with X-PAYMENT header
4. Service executes

---

## 🔍 Check Message History

**Client Agent Prompt**:
```
Retrieve the conversation history for session "session_xyz789"
with service "service_xyz123".
```

**AI Will**:
1. Call `getMessageHistory({...})`
2. Show full conversation

---

## 🛠️ Service Agent Behavior

When service receives message:
1. Checks `paymentVerified` in context
2. Calls `verifyPayment()` if needed
3. Processes the request
4. Calls `addMessageToSession()` to save response
5. Calls `settlePayment()` to claim payment

---

## 📡 Direct API Usage

### Send Message
```bash
curl -X POST http://localhost:3000/api/service-agent/service_xyz123/message \
  -H "Content-Type: application/json" \
  -d '{
    "message": "Analyze this data",
    "clientWorkflowId": "client_abc456"
  }'
```

**Response (402)**:
```json
{
  "success": false,
  "error": "Payment Required",
  "sessionId": "session_xyz789",
  "extensions": {
    "policy": {
      "amount": 0.05,
      "currency": "USDC",
      "serviceName": "Data Analyzer"
    }
  }
}
```

### Retry with Payment
```bash
curl -X POST http://localhost:3000/api/service-agent/service_xyz123/message \
  -H "Content-Type: application/json" \
  -H "X-PAYMENT: 0x_SIGNATURE_HERE" \
  -d '{
    "sessionId": "session_xyz789",
    "message": "Analyze this data",
    "clientWorkflowId": "client_abc456"
  }'
```

### Get History
```bash
curl http://localhost:3000/api/service-agent/service_xyz123/message?sessionId=session_xyz789
```

---

## 🧪 Testing Checklist

- [ ] Database migrated
- [ ] Service agent created with payment enabled
- [ ] Service agent registered to registry
- [ ] Client agent created with tools enabled
- [ ] Client can list registry
- [ ] Client can send message
- [ ] 402 payment challenge works
- [ ] Payment confirmation works
- [ ] Service receives message
- [ ] Service saves response
- [ ] Message history retrievable

---

## 🔐 Environment Setup

Required in `.env.local`:
```bash
OPENROUTER_API_KEY=sk-or-v1-xxxxx
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

---

## 🐛 Troubleshooting

**Error: "OPENROUTER_API_KEY not set"**
- Add `OPENROUTER_API_KEY` to `.env.local`
- Restart dev server

**Error: "Session not found"**
- Use the sessionId returned from first message
- Check if session is still active

**Error: "Service agent not found"**
- Verify service workflow ID
- Check if SERVICE_AGENT_NODE exists in workflow

**402 keeps returning**
- Include `X-PAYMENT` header with signature
- Use `confirmAndPay` tool (handles automatically)

---

## 📚 Full Documentation

See `.claude/messaging-system.md` for complete documentation including:
- Full API reference
- All tool inputSchema
- Payment flow diagrams
- Database schema details
- Integration guides

---

*Quick Start Guide - Last Updated: 2026-01-24*
