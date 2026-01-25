"use client";

import React, { useState, useRef, useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card } from "@/components/ui/card";
import { Avatar } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { ScrollArea } from "@/components/ui/scroll-area";
import {
  SendIcon,
  BotIcon,
  UserIcon,
  Loader2Icon,
  CheckCircle2Icon,
  XCircleIcon,
  CreditCardIcon,
  SparklesIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { PaymentApprovalDialog } from "./payment-approval-dialog";

export type Message = {
  id: string;
  role: "user" | "assistant" | "system";
  content: string;
  timestamp: Date;
  toolCalls?: ToolCall[];
  status?: "pending" | "success" | "error";
  paymentRequired?: boolean;
  paymentPolicy?: PaymentPolicy;
};

export type ToolCall = {
  id: string;
  name: string;
  args: Record<string, any>;
  result?: any;
  status: "pending" | "success" | "error";
};

export type PaymentPolicy = {
  price: string;      // "$0.01" - x402 standard
  payTo: string;      // "0x..." - x402 standard
  network: string;    // "monad-testnet" - x402 standard
  token?: string;     // "USDC" - x402 standard (optional)
  config?: {          // x402 standard for custom fields
    serviceName: string;
    description?: string;
    workflowId: string;
    sessionId: string;
  };
};

export function AgentTerminal() {
  const [messages, setMessages] = useState<Message[]>([
    {
      id: "welcome",
      role: "system",
      content:
        "👋 Welcome to Shinrai Agent Terminal\n\nI'm your AI concierge for discovering and using professional services on the Shinrai network.\n\n💡 **What I can do:**\n• Discover available services\n• Connect you with service providers\n• Handle payments securely through x402 protocol\n• Execute requests on your behalf\n\n**Try asking:**\n• \"Show me available services\"\n• \"I need weather data for Tokyo\"\n• \"Find a data analysis service\"\n\nHow can I assist you today?",
      timestamp: new Date(),
    },
  ]);
  const [input, setInput] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [sessionId, setSessionId] = useState<string | null>(null);
  const [pendingPayment, setPendingPayment] = useState<{
    policy: any; // x402 standard policy with config
    sessionId: string;
    message: string;
    messageId: string;
  } | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Smooth scroll to bottom when messages change
    if (scrollRef.current) {
      const scrollElement = scrollRef.current;
      scrollElement.scrollTo({
        top: scrollElement.scrollHeight,
        behavior: 'smooth'
      });
    }
  }, [messages]);

  useEffect(() => {
    // Also scroll when loading state changes
    if (!isLoading && scrollRef.current) {
      const scrollElement = scrollRef.current;
      setTimeout(() => {
        scrollElement.scrollTo({
          top: scrollElement.scrollHeight,
          behavior: 'smooth'
        });
      }, 100);
    }
  }, [isLoading]);

  const handleSendMessage = async () => {
    if (!input.trim() || isLoading) return;

    const userMessage: Message = {
      id: Date.now().toString(),
      role: "user",
      content: input,
      timestamp: new Date(),
      status: "success",
    };

    setMessages((prev) => [...prev, userMessage]);
    setInput("");
    setIsLoading(true);

    try {
      const response = await fetch("/api/agent-terminal/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include", // Send cookies with request
        body: JSON.stringify({
          message: input,
          sessionId,
        }),
      });

      const data = await response.json();

      if (data.paymentRequired) {
        // Handle payment required
        const serviceName = data.policy?.config?.serviceName || "Service";
        const amount = data.policy?.price || "$0";
        const token = data.policy?.token || "USDC";

        setPendingPayment({
          policy: data.policy,
          sessionId: data.sessionId,
          message: input,
          messageId: data.messageId,
        });

        const assistantMessage: Message = {
          id: data.messageId,
          role: "assistant",
          content: `The service "${serviceName}" requires payment of ${amount} ${token} to proceed.\n\nWould you like to approve this payment?`,
          timestamp: new Date(),
          status: "success",
          paymentRequired: true,
          paymentPolicy: data.policy,
        };

        setMessages((prev) => [...prev, assistantMessage]);
      } else if (data.success) {
        // Extract plain text from response (handle both string and object formats)
        let responseContent = data.response;
        if (typeof data.response === "object" && data.response?.text) {
          responseContent = data.response.text;
        } else if (typeof data.response === "string") {
          try {
            const parsed = JSON.parse(data.response);
            if (parsed?.text) {
              responseContent = parsed.text;
            }
          } catch {
            // Keep as is if not JSON
            responseContent = data.response;
          }
        }

        const assistantMessage: Message = {
          id: data.messageId || Date.now().toString(),
          role: "assistant",
          content: responseContent,
          timestamp: new Date(),
          status: "success",
          toolCalls: data.toolCalls,
        };

        setMessages((prev) => [...prev, assistantMessage]);
        if (data.sessionId) {
          setSessionId(data.sessionId);
        }
      } else {
        const errorMessage: Message = {
          id: Date.now().toString(),
          role: "assistant",
          content: `Error: ${data.error || "Failed to process your request"}`,
          timestamp: new Date(),
          status: "error",
        };

        setMessages((prev) => [...prev, errorMessage]);
      }
    } catch (error) {
      const errorMessage: Message = {
        id: Date.now().toString(),
        role: "assistant",
        content: `Error: ${error instanceof Error ? error.message : "Network error"}`,
        timestamp: new Date(),
        status: "error",
      };

      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handlePaymentApproval = async (approved: boolean) => {
    if (!pendingPayment) return;

    setPendingPayment(null);

    if (!approved) {
      const cancelMessage: Message = {
        id: Date.now().toString(),
        role: "assistant",
        content: "Payment cancelled. Let me know if you need anything else!",
        timestamp: new Date(),
        status: "success",
      };
      setMessages((prev) => [...prev, cancelMessage]);
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch("/api/agent-terminal/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        credentials: "include", // Send cookies with request
        body: JSON.stringify({
          message: pendingPayment.message,
          sessionId: pendingPayment.sessionId,
          confirmPayment: true,
          policy: pendingPayment.policy,
        }),
      });

      const data = await response.json();

      if (data.success) {
        // Extract plain text from response (handle both string and object formats)
        let responseContent = data.response;
        if (typeof data.response === "object" && data.response?.text) {
          responseContent = data.response.text;
        } else if (typeof data.response === "string") {
          try {
            const parsed = JSON.parse(data.response);
            if (parsed?.text) {
              responseContent = parsed.text;
            }
          } catch {
            // Keep as is if not JSON
            responseContent = data.response;
          }
        }

        const assistantMessage: Message = {
          id: data.messageId || Date.now().toString(),
          role: "assistant",
          content: responseContent,
          timestamp: new Date(),
          status: "success",
          toolCalls: data.toolCalls,
        };

        setMessages((prev) => [...prev, assistantMessage]);
      } else {
        const errorMessage: Message = {
          id: Date.now().toString(),
          role: "assistant",
          content: `Payment error: ${data.error || "Failed to process payment"}`,
          timestamp: new Date(),
          status: "error",
        };

        setMessages((prev) => [...prev, errorMessage]);
      }
    } catch (error) {
      const errorMessage: Message = {
        id: Date.now().toString(),
        role: "assistant",
        content: `Payment error: ${error instanceof Error ? error.message : "Network error"}`,
        timestamp: new Date(),
        status: "error",
      };

      setMessages((prev) => [...prev, errorMessage]);
    } finally {
      setIsLoading(false);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === "Enter" && !e.shiftKey) {
      e.preventDefault();
      handleSendMessage();
    }
  };

  return (
    <>
      <div className="flex flex-col h-full max-w-7xl mx-auto w-full p-4 overflow-hidden bg-[#070709]">
        {/* Header */}
        <div className="mb-4 pb-4 border-b border-[#232323] shrink-0">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-[#E1C4E9]/10 rounded-lg shrink-0">
              <SparklesIcon className="h-6 w-6 text-[#E1C4E9]" />
            </div>
            <div className="min-w-0 flex-1">
              <h1 className="text-2xl font-semibold text-white">AI Agent Terminal</h1>
              <p className="text-sm text-[#94A3B8] truncate">
                Interact with service agents through x402 payment protocol
              </p>
            </div>
          </div>
        </div>

        {/* Messages */}
        <div className="flex-1 overflow-hidden">
          <ScrollArea className="h-full pr-4">
            <div ref={scrollRef} className="space-y-4 pb-4">
              {messages.map((message) => (
                <MessageBubble key={message.id} message={message} />
              ))}
              {isLoading && (
                <div className="flex items-start gap-3 w-full">
                  <Avatar className="h-8 w-8 bg-[#E1C4E9]/10 flex items-center justify-center shrink-0 border border-[#232323]">
                    <BotIcon className="h-4 w-4 text-[#E1C4E9]" />
                  </Avatar>
                  <Card className="p-4 flex-1 min-w-0 bg-[#0B0B0E] border-[#232323] rounded-xl shadow-[0_0_25px_rgba(0,0,0,0.8)]">
                    <div className="flex items-center gap-2 text-[#94A3B8]">
                      <Loader2Icon className="h-4 w-4 animate-spin text-[#E1C4E9]" />
                      <span className="text-sm">Thinking...</span>
                    </div>
                  </Card>
                </div>
              )}
            </div>
          </ScrollArea>
        </div>

        {/* Input */}
        <div className="mt-4 pt-4 border-t border-[#232323] shrink-0">
          <div className="flex gap-2">
            <Input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder="What do you need? (e.g., 'list services', 'analyze my data')"
              disabled={isLoading}
              className="flex-1 bg-black/50 border-[#232323] text-white placeholder:text-[#94A3B8] focus:border-[#E1C4E9] focus-visible:ring-[#E1C4E9]/20"
            />
            <Button onClick={handleSendMessage} disabled={isLoading || !input.trim()} className="shrink-0 bg-[#E1C4E9] text-[#070709] hover:bg-[#E1C4E9]/90">
              {isLoading ? (
                <Loader2Icon className="h-4 w-4 animate-spin" />
              ) : (
                <SendIcon className="h-4 w-4" />
              )}
            </Button>
          </div>
          {sessionId && (
            <p className="text-xs text-[#94A3B8] mt-2 truncate">
              Session: {sessionId}
            </p>
          )}
        </div>
      </div>

      {/* Payment Approval Dialog */}
      {pendingPayment && (
        <PaymentApprovalDialog
          policy={pendingPayment.policy}
          onApprove={() => handlePaymentApproval(true)}
          onCancel={() => handlePaymentApproval(false)}
        />
      )}
    </>
  );
}

function MessageBubble({ message }: { message: Message }) {
  const isUser = message.role === "user";
  const isSystem = message.role === "system";

  return (
    <div className={cn("flex items-start gap-3 w-full", isUser && "flex-row-reverse")}>
      <Avatar
        className={cn(
          "h-8 w-8 flex items-center justify-center shrink-0 border border-[#232323]",
          isUser
            ? "bg-[#E1C4E9] text-[#070709]"
            : "bg-[#E1C4E9]/10 text-[#E1C4E9]"
        )}
      >
        {isUser ? (
          <UserIcon className="h-4 w-4" />
        ) : (
          <BotIcon className="h-4 w-4" />
        )}
      </Avatar>

      <div className={cn("flex-1 min-w-0 space-y-2", isUser && "flex flex-col items-end")}>
        <Card
          className={cn(
            "p-4 w-full overflow-hidden rounded-xl border-[#232323]",
            isUser && "bg-[#E1C4E9] text-[#070709] shadow-[0_0_25px_rgba(225,196,233,0.15)]",
            isSystem && "bg-[#0B0B0E] text-white shadow-[0_0_25px_rgba(0,0,0,0.8)]",
            !isUser && !isSystem && "bg-[#0B0B0E] text-white shadow-[0_0_25px_rgba(0,0,0,0.8)]"
          )}
        >
          <div className="text-sm leading-relaxed break-words hyphens-auto" style={{ wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
            {message.content.split('\n').map((line, i) => (
              <React.Fragment key={i}>
                {line}
                {i < message.content.split('\n').length - 1 && <br />}
              </React.Fragment>
            ))}
          </div>

          {message.paymentRequired && message.paymentPolicy && (
            <div className="mt-3 pt-3 border-t border-[#232323]">
              <div className="flex items-center gap-2 text-sm font-medium">
                <CreditCardIcon className="h-4 w-4 text-[#E1C4E9]" />
                <span className={isUser ? "text-[#070709]" : "text-[#E1C4E9]"}>
                  Payment Required: {message.paymentPolicy.amount} {message.paymentPolicy.currency}
                </span>
              </div>
            </div>
          )}
        </Card>

        {message.toolCalls && message.toolCalls.length > 0 && (
          <div className="space-y-2 w-full">
            {message.toolCalls.map((tool) => (
              <ToolCallDisplay key={tool.id} toolCall={tool} />
            ))}
          </div>
        )}

        <p className="text-xs text-[#94A3B8] px-1">
          {message.timestamp.toLocaleTimeString()}
        </p>
      </div>
    </div>
  );
}

function ToolCallDisplay({ toolCall }: { toolCall: ToolCall }) {
  const [isExpanded, setIsExpanded] = React.useState(false);

  // Create user-friendly summary based on tool type
  const getSummary = () => {
    if (toolCall.name === "listRegistry") {
      const count = toolCall.result?.count || 0;
      const agents = toolCall.result?.agents || [];
      if (count > 0 && agents.length > 0) {
        const serviceNames = agents.slice(0, 2).map((a: any) => a.description || a.name).join(", ");
        return count > 2 ? `${serviceNames}, and ${count - 2} more` : serviceNames;
      }
      return `Found ${count} service${count !== 1 ? 's' : ''}`;
    } else if (toolCall.name === "sendMessage") {
      if (toolCall.result?.paymentRequired) {
        return "Payment required";
      }
      return toolCall.result?.success ? "Request sent successfully" : "Failed to send request";
    } else if (toolCall.name === "confirmAndPay") {
      if (toolCall.result?.success) {
        const amount = toolCall.result?.amount || 0;
        const currency = toolCall.result?.currency || "USDC";
        return `Payment of ${amount} ${currency} completed`;
      }
      return "Payment failed";
    } else if (toolCall.name === "getMessageHistory") {
      const count = toolCall.result?.messageCount || 0;
      return `Retrieved ${count} message${count !== 1 ? 's' : ''}`;
    } else if (toolCall.name === "verifyPaymentStatus") {
      const status = toolCall.result?.paymentStatus;
      return status ? `Payment status: ${status}` : "Checked payment status";
    }
    return toolCall.name;
  };

  return (
    <Card className="p-3 bg-black/50 border-[#232323] w-full overflow-hidden rounded-xl">
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          <Badge variant="secondary" className="text-xs shrink-0 bg-[#E1C4E9]/10 text-[#E1C4E9] border-[#232323]">
            {toolCall.name}
          </Badge>
          <span className="text-xs text-[#94A3B8] truncate">
            {getSummary()}
          </span>
          {toolCall.status === "pending" && (
            <Loader2Icon className="h-3 w-3 animate-spin text-[#E1C4E9] shrink-0" />
          )}
          {toolCall.status === "success" && (
            <CheckCircle2Icon className="h-3 w-3 text-[#E1C4E9] shrink-0" />
          )}
          {toolCall.status === "error" && (
            <XCircleIcon className="h-3 w-3 text-red-400 shrink-0" />
          )}
        </div>
        {toolCall.result && (
          <Button
            variant="ghost"
            size="sm"
            className="h-6 px-2 text-xs shrink-0 border-[#232323] text-[#94A3B8] hover:text-white hover:bg-[#0B0B0E]"
            onClick={() => setIsExpanded(!isExpanded)}
          >
            {isExpanded ? "Hide" : "Details"}
          </Button>
        )}
      </div>
      {isExpanded && toolCall.result && (
        <pre className="text-xs mt-2 p-2 bg-black rounded text-[#94A3B8] overflow-x-auto max-h-48 overflow-y-auto border border-[#232323]">
          {JSON.stringify(toolCall.result, null, 2)}
        </pre>
      )}
    </Card>
  );
}
