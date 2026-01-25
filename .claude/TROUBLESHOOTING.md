# Troubleshooting Guide

Common issues and solutions when testing the client-service agent system.

---

## 🔴 Database Issues

### Error: "Prisma Client Not Generated"

**Symptoms**:
```
Error: @prisma/client did not initialize yet
```

**Solution**:
```bash
npx prisma generate
```

---

### Error: "sessionStore fields don't exist"

**Symptoms**:
```
Error: Unknown field clientWorkflowId
```

**Solution**:
```bash
# Create migration
npx prisma migrate dev --name add_messaging_fields

# Regenerate client
npx prisma generate

# Restart server
```

---

### Migration Failed

**Symptoms**:
```
Error: Column already exists
```

**Solution**:
```bash
# Reset database (⚠️ deletes all data)
npx prisma migrate reset

# Or manually fix in Prisma Studio
npx prisma studio
```

---

## 🔴 Environment Variable Issues

### Error: "OPENROUTER_API_KEY is not set"

**Symptoms**:
```
NonRetriableError: OPENROUTER_API_KEY environment variable is not set
```

**Solution**:
1. Check `.env.local` exists
2. Add: `OPENROUTER_API_KEY=sk-or-v1-...`
3. Restart dev server: `bun run dev`

---

### Error: "Failed to fetch registry"

**Symptoms**:
```
Error: fetch failed
```

**Solution**:
1. Check `.env.local` has:
   ```
   NEXT_PUBLIC_APP_URL=http://localhost:3000
   ```
2. Restart server

---

## 🔴 Node Issues

### Dialog Won't Open

**Symptoms**:
- Click on client-agent node
- Dialog doesn't appear
- Console shows errors

**Solution**:
1. Check browser console (F12)
2. Look for specific error
3. Most common: Empty SelectItem value
   - Already fixed in latest code
4. Clear browser cache
5. Hard refresh: `Ctrl+Shift+R`

---

### Node Not Appearing in Selector

**Symptoms**:
- Can't find CLIENT_AGENT_NODE or SERVICE_AGENT_NODE

**Solution**:
1. Check `src/generated/prisma/enums.ts`:
   ```typescript
   CLIENT_AGENT_NODE: 'CLIENT_AGENT_NODE',
   SERVICE_AGENT_NODE: 'SERVICE_AGENT_NODE',
   ```
2. If missing, run:
   ```bash
   npx prisma generate
   ```
3. Restart server

---

## 🔴 Workflow Execution Issues

### Execution Fails Immediately

**Symptoms**:
```
Status: FAILED
Error: Variable name is missing
```

**Solution**:
1. Open node configuration
2. Fill all required fields:
   - Variable Name
   - Prompt (for client agent)
   - Service Name (for service agent)
3. Save and retry

---

### Tools Not Working

**Symptoms**:
- Client agent doesn't use listRegistry
- No tool calls in output

**Solution**:
1. Check "Enable Service Agent Tools" is ON
2. Prompt must explicitly ask to use tools:
   ```
   Use listRegistry to discover services
   ```
3. Check execution output for tool usage:
   ```json
   {
     "steps": [
       {
         "toolCalls": [...]
       }
     ]
   }
   ```

---

## 🔴 Messaging Issues

### Error: "Session not found"

**Symptoms**:
```
{
  "success": false,
  "error": "Session not found"
}
```

**Solution**:
1. Check sessionId is correct
2. Verify session exists in database:
   ```bash
   npx prisma studio
   # Check sessionStore table
   ```
3. Create new session:
   ```json
   {
     "message": "...",
     "clientWorkflowId": "...",
     "createNewSession": true
   }
   ```

---

### Error: "Service agent not found"

**Symptoms**:
```
{
  "success": false,
  "error": "Service agent not found"
}
```

**Solution**:
1. Verify service workflow ID is correct
2. Check service has SERVICE_AGENT_NODE:
   ```bash
   npx prisma studio
   # Check Workflow → nodes → type = "SERVICE_AGENT_NODE"
   ```
3. Service must be registered:
   ```bash
   curl http://localhost:3000/api/agent-registry
   # Should list your service
   ```

---

## 🔴 Payment Issues

### 402 Keeps Returning

**Symptoms**:
- Send message with X-PAYMENT header
- Still get 402 response

**Solution**:
1. Check header format:
   ```bash
   -H "X-PAYMENT: 0x_PAYMENT_SIGNATURE_..."
   ```
2. Session must be same as from first 402:
   ```json
   {
     "sessionId": "session_from_402_response"
   }
   ```
3. Check session paymentStatus:
   ```bash
   npx prisma studio
   # sessionStore → paymentStatus should be "paid"
   ```

---

### Payment Not Verified

**Symptoms**:
- Service agent doesn't see paymentVerified

**Solution**:
1. Check workflow context in service agent:
   ```typescript
   const paymentVerified = context.paymentVerified;
   // Should be true
   ```
2. Verify session payment status:
   ```bash
   curl "http://localhost:3000/api/service-agent/SERVICE_ID/message?sessionId=SESSION_ID"
   # Check paymentStatus: "paid"
   ```

---

## 🔴 Registry Issues

### Service Not Showing in Registry

**Symptoms**:
```bash
curl http://localhost:3000/api/agent-registry
# Returns empty array or doesn't include your service
```

**Solution**:
1. Check "Register to Registry" is enabled in service agent config
2. Execute service agent workflow at least once
3. Verify in database:
   ```bash
   npx prisma studio
   # Check AgentRegistry table
   ```
4. Manually register:
   ```bash
   curl -X POST http://localhost:3000/api/agent-registry \
     -H "Content-Type: application/json" \
     -d '{
       "workflowId": "YOUR_SERVICE_WORKFLOW_ID",
       "workflowName": "Data Analysis",
       "agentDescription": "Analysis service",
       "agentServices": "analyze_data"
     }'
   ```

---

## 🔴 API Issues

### Error: 404 Not Found on API

**Symptoms**:
```
GET /api/service-agent/abc123/message 404
```

**Solution**:
1. Check URL format:
   ```
   POST /api/service-agent/{workflowId}/message
   GET /api/service-agent/{workflowId}/message?sessionId=...
   ```
2. Verify file exists:
   ```
   src/app/api/service-agent/[workflowId]/message/route.ts
   ```
3. Restart dev server

---

### Error: 500 Internal Server Error

**Symptoms**:
```
POST /api/service-agent/abc123/message 500
```

**Solution**:
1. Check server logs in terminal
2. Common causes:
   - Database connection issue
   - Invalid JSON in request
   - Missing required fields
3. Test with curl:
   ```bash
   curl -X POST http://localhost:3000/api/service-agent/ID/message \
     -H "Content-Type: application/json" \
     -d '{
       "message": "test",
       "clientWorkflowId": "client_id"
     }' \
     -v
   ```

---

## 🔴 Inngest Issues

### Workflow Not Triggering

**Symptoms**:
- Message sent successfully
- But service agent workflow doesn't execute

**Solution**:
1. Check Inngest Dev Server is running:
   ```bash
   # Should be running with dev server
   # Check: http://localhost:8288
   ```
2. Verify channel registered in `inngest/functions.ts`:
   ```typescript
   channels: [
     ...
     serviceAgentChannel(),
     clientAgentChannel(),
   ]
   ```
3. Check Inngest logs for errors

---

## 🔴 Type Errors

### TypeScript Compilation Errors

**Symptoms**:
```
Type 'string' is not assignable to type 'never'
```

**Solution**:
1. Regenerate Prisma types:
   ```bash
   npx prisma generate
   ```
2. Restart TypeScript server in VSCode:
   - `Ctrl+Shift+P`
   - "TypeScript: Restart TS Server"
3. Check imports are correct

---

## 🔴 Build Issues

### Build Fails

**Symptoms**:
```bash
bun run build
# Error: Module not found
```

**Solution**:
1. Clear `.next` folder:
   ```bash
   rm -rf .next
   ```
2. Reinstall dependencies:
   ```bash
   bun install
   ```
3. Try build again:
   ```bash
   bun run build
   ```

---

## 🛠️ Debug Checklist

When something doesn't work:

```
[ ] Check server is running (localhost:3000)
[ ] Check .env.local has OPENROUTER_API_KEY
[ ] Check database migration completed
[ ] Check Prisma client generated
[ ] Check browser console for errors (F12)
[ ] Check server terminal for errors
[ ] Check Prisma Studio for data
[ ] Check Inngest Dev Server (localhost:8288)
[ ] Try hard refresh browser (Ctrl+Shift+R)
[ ] Try restarting dev server
```

---

## 📞 Getting More Help

1. **Check Documentation**:
   - `.claude/messaging-system.md`
   - `.claude/COMPLETE-SETUP-GUIDE.md`

2. **Check Logs**:
   - Browser Console (F12)
   - Server Terminal
   - Inngest Dev Server

3. **Verify Database**:
   ```bash
   npx prisma studio
   ```

4. **Test APIs Directly**:
   ```bash
   curl http://localhost:3000/api/agent-registry
   ```

---

*Troubleshooting Guide - Last Updated: 2026-01-24*
