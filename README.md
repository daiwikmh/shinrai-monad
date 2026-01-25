## SHINRAI

Core Agent Types

1. Client Agent (Consumer-Side)

Purpose
Acts as the buyer/initiator. It discovers service agents, negotiates payments, and invokes services.

Capabilities

List registered Service Agents from the registry

Send messages to a selected Service Agent

Handle x402 payment flows:

Sign and submit payments

Cancel payment requests

Invoke tools exposed by Service Agents post-payment

Key Responsibility
The Client Agent does not provide services. It strictly orchestrates discovery, authorization, and consumption.

---

1. Service Agent (Provider-Side)

Purpose
Acts as a paid service provider. Exposes product or service functionality behind a mandatory x402 paywall.

Capabilities

Define product/service tools (APIs, computations, data access, etc.)

Enforce payment by throwing an x402 Payment Required exception

Verify payment signatures received from Client Agents

Settle payments on the Monad chain

Resume execution after successful payment verification

Key Responsibility
No free execution. Every meaningful action is cryptographically gated.

---

Workflow-Centric Design

Workflow Editor

Built using React Flow

Agents (Client or Service) are instantiated as workflow nodes

Each agent is tied to a workflow ID, which becomes its execution identity

Service Agent Registration

When a Service Agent is created, it exposes a “Register to Registry” action

This publishes:

Workflow ID

Agent metadata

Available tools

Once registered, the Service Agent becomes discoverable by Client Agents

---

Registry & Discovery

Central registry maintains all published Service Agents

Client Agents query the registry to:

Discover available services

Resolve workflow IDs

The workflow ID is the canonical routing key for all agent-to-agent communication

---

Communication Flow

1. Client Agent selects a Service Agent from the registry
2. Client sends a message referencing the Service Agent’s workflow ID
3. Message hits the Service Agent API endpoint
4. Backend extracts the workflow ID
5. Inngest triggers:

Session initialization

Conversation execution within the correct workflow

1. Service Agent either:

Executes immediately (if already authorized), or

Throws x402 and waits for payment confirmation

---

Payment Flow (x402 on Monad)

1. Service Agent throws x402 Payment Required
2. Client Agent receives payment requirements
3. Client signs and submits payment using x402 tools
4. Signed payment is sent back to Service Agent
5. Service Agent:

Verifies signature

Settles payment on Monad

1. Execution resumes and tools are unlocked

This is deterministic, verifiable, and chain-enforced. No trust assumptions.

---

API Layer

Service Agents expose a dedicated API endpoint

Endpoint responsibilities:

Receive messages from Client Agents

Extract workflow ID

Delegate execution to Inngest

Maintain session and conversation state

---

Technology Stack Summary

Framework: Next.js (TypeScript)

Agent Runtime: Vercel AI SDK

Workflow Visualization: React Flow

Event Orchestration: Inngest

Payments: x402 protocol on Monad

Execution Model: Workflow-scoped, event-driven, payment-gated agents

---

Bottom Line

This architecture delivers:

Decentralized, pay-per-call AI services

Strong payment enforcement at execution level

Clear separation of consumer and provider agents

Scalable, workflow-driven orchestration
