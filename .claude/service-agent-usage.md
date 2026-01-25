# Service Agent Usage Guide

## Overview
This guide explains how to use the Service Agent and Client Agent components in your workflows.

---

## Creating a Service Agent Workflow

### Step 1: Create Workflow
1. Open the workflow editor
2. Click "Add Node" → "Service Agent"
3. Configure the service agent node

### Step 2: Configure Service Agent

**Required Fields:**
- **Variable Name**: Unique identifier (e.g., `myDataService`)
- **Service Name**: Public name (e.g., "Data Analysis Service")
- **Service Description**: What the service provides
- **Service Tools/APIs**: Comma-separated list of capabilities
- **AI Model Credential**: Select OpenRouter credential
- **AI Model**: Choose model (e.g., DeepSeek)

**Optional Fields:**
- **System Prompt**: Custom behavior instructions
- **Max Agentic Steps**: 1-20 (default: 5)
- **Max Tokens**: 256-8192 (default: 4096)

**Payment Settings:**
- **x402 Payment Required**: Toggle to enable payment gateway
- **Payment Amount**: Price in USDC per service call
- **Register to Registry**: Make discoverable by client agents

### Step 3: Save and Deploy
1. Save the workflow
2. The workflow will get a unique workflow ID
3. If "Register to Registry" is enabled, it auto-registers on first execution

### Step 4: Access Your Service

**Service Endpoint:**
```
POST /api/service-agent/{workflowId}
```

**Query Service Info:**
```
GET /api/service-agent/{workflowId}
```

---

## Using a Client Agent to Call Services

### Step 1: Create Client Agent Workflow
1. Open workflow editor
2. Add "Client Agent" node
3. Configure client agent

### Step 2: Discover Available Services

**Option A: Via API**
```javascript
// GET /api/agent-registry
const response = await fetch('/api/agent-registry?search=data');
const { agents } = await response.json();
```

**Option B: Via Server Action**
```typescript
import { queryServiceAgents } from '@/features/executions/components/client-agent/actions';

const agents = await queryServiceAgents({
  minimumStake: 100, // TODO: Requires Monad contract integration
  serviceType: 'data-analysis'
});
```

### Step 3: Invoke Service Agent

**Without Payment (Free Service):**
```javascript
const response = await fetch(`/api/service-agent/${workflowId}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({
    task: 'Analyze this dataset',
    data: {...}
  })
});
```

**With Payment (x402 Protocol):**
```javascript
// First request - will return 402
const challenge = await fetch(`/api/service-agent/${workflowId}`, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify({ task: 'Analyze dataset' })
});

if (challenge.status === 402) {
  const { extensions } = await challenge.json();
  const policy = extensions.policy;

  // Show user payment approval dialog
  // User confirms: "Service costs 0.05 USDC. Proceed?"

  // TODO: Sign payment with embedded wallet (EIP-712)
  const signature = await signPayment(policy);

  // Retry with payment signature
  const response = await fetch(`/api/service-agent/${workflowId}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'X-PAYMENT': signature
    },
    body: JSON.stringify({ task: 'Analyze dataset' })
  });

  const result = await response.json();
}
```

---

## Agent Registry API Reference

### List All Service Agents
```http
GET /api/agent-registry
```

**Query Parameters:**
- `search`: Filter by name, description, or services
- `minimumStake`: Filter by minimum stake (TODO)
- `serviceType`: Filter by service category (TODO)

**Response:**
```json
{
  "success": true,
  "count": 5,
  "agents": [
    {
      "workflowId": "abc123",
      "name": "Data Analysis Service",
      "description": "Advanced data analysis and visualization",
      "services": ["analyze_data", "generate_report"],
      "paymentRequired": true,
      "paymentAmount": 0.05,
      "currency": "USDC",
      "endpoint": "/api/service-agent/abc123",
      "stake": 0,
      "slashingBond": 0
    }
  ]
}
```

### Register Service Agent
```http
POST /api/agent-registry
Content-Type: application/json

{
  "workflowId": "workflow_123",
  "workflowName": "My Data Service",
  "agentDescription": "Provides data analysis",
  "agentServices": "analyze, visualize, report"
}
```

---

## x402 Payment Flow

### Payment Challenge Format
```json
{
  "success": false,
  "error": "Payment Required",
  "extensions": {
    "policy": {
      "serviceName": "Data Analysis Service",
      "description": "Provides advanced data analysis",
      "amount": 0.05,
      "currency": "USDC",
      "chain": "monad",
      "paymentAddress": "0x742d35...",
      "workflowId": "abc123"
    }
  }
}
```

### Payment Header Format
```http
X-PAYMENT: {EIP-712-signature}
```

**TODO:** Implement EIP-712 signature generation and verification

---

## Database Schema

### AgentRegistry Table
```prisma
model AgentRegistry {
  id               String @id @default(cuid())
  workflowId       String @unique
  workflowname     String
  agentDescription String
  agentServices    String
}
```

Stores all registered service agents for discovery.

---

## Example Use Cases

### Use Case 1: Data Analysis Service
**Service Agent:**
- Name: "AI Data Analyzer"
- Tools: `analyze_dataset, generate_insights, create_visualizations`
- Payment: 0.1 USDC per analysis
- Registered: Yes

**Client Agent:**
1. Discovers via registry: `GET /api/agent-registry?search=data`
2. User approves payment: 0.1 USDC
3. Signs transaction with embedded wallet
4. Invokes service: `POST /api/service-agent/{workflowId}`
5. Receives analysis results

### Use Case 2: Free Research Assistant
**Service Agent:**
- Name: "Research Helper"
- Tools: `search_papers, summarize, extract_citations`
- Payment: Not required (free service)
- Registered: Yes

**Client Agent:**
1. Discovers via registry
2. Directly invokes: `POST /api/service-agent/{workflowId}`
3. No payment needed
4. Receives research results

---

## Next Steps

1. **Implement Payment Signing**: EIP-712 typed data structure
2. **Monad Contract Integration**: Deploy slashing contract
3. **Embedded Wallet**: Privy/Thirdweb integration
4. **Stake Verification**: Query agent stakes from Monad
5. **Arbiter Service**: Dispute resolution and finality

---

*Last Updated: 2026-01-24*
