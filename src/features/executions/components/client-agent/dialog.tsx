"use client";

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import z from "zod";
import {
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
} from "@/components/ui/form";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { zodResolver } from "@hookform/resolvers/zod";
import { useForm, useWatch } from "react-hook-form";
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { AVAILABLE_MODELS } from "../open-router-node/dialog";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

const formSchema = z.object({
  variableName: z
    .string()
    .min(1, "Variable name is required")
    .regex(/^[a-zA-Z_$][a-zA-Z0-9_$]*$/, {
      message:
        "Variable name must start with a letter or underscore and contain only letters, numbers, or underscores",
    }),
  model: z.enum(AVAILABLE_MODELS),
  prompt: z.string().min(1, { message: "Prompt is required" }),
  enableServiceAgentTools: z.boolean(),
  systemPrompt: z.string().optional(),
  maxRetries: z.number().min(1).max(20),
  maxTokens: z.number().min(256).max(8192),
});

export type ClientAgentFormValues = z.infer<typeof formSchema>;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: z.infer<typeof formSchema>) => void;
  defaultValues?: Partial<ClientAgentFormValues>;
}

export const ClientAgentDialog = ({
  open,
  onOpenChange,
  onSubmit,
  defaultValues = {},
}: Props) => {
  const form = useForm<ClientAgentFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      variableName: defaultValues.variableName ?? "",
      prompt: defaultValues.prompt ?? "",
      model: defaultValues.model ?? AVAILABLE_MODELS[0],
      enableServiceAgentTools: defaultValues.enableServiceAgentTools ?? false,
      systemPrompt: defaultValues.systemPrompt ?? "",
      maxRetries: defaultValues.maxRetries ?? 5,
      maxTokens: defaultValues.maxTokens ?? 4096,
    },
  });

  const watchVariableName =
    useWatch({
      control: form.control,
      name: "variableName",
    }) || "clientAgent";

  const handleSubmit = (values: z.infer<typeof formSchema>) => {
    onSubmit(values);
    onOpenChange(false);
  };

  const watchEnableServiceAgentTools = useWatch({
    control: form.control,
    name: "enableServiceAgentTools",
  });

  useEffect(() => {
    if (open) {
      form.reset({
        variableName: defaultValues.variableName ?? "",
        prompt: defaultValues.prompt ?? "",
        model: defaultValues.model ?? AVAILABLE_MODELS[0],
        enableServiceAgentTools: defaultValues.enableServiceAgentTools ?? false,
        systemPrompt: defaultValues.systemPrompt ?? "",
        maxRetries: defaultValues.maxRetries ?? 5,
        maxTokens: defaultValues.maxTokens ?? 4096,
      });
    }
  }, [form, open, defaultValues]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Client Agent Configuration</DialogTitle>
          <DialogDescription>
            Configure a client-side AI agent for workflow orchestration and task execution.
            Will be integrated with agent registry for service discovery.
          </DialogDescription>
        </DialogHeader>
        <Form {...form}>
          <form
            onSubmit={form.handleSubmit(handleSubmit)}
            className="space-y-6 mt-4"
          >
            {/* Variable Name */}
            <FormField
              control={form.control}
              name="variableName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Variable Name</FormLabel>
                  <FormControl>
                    <Input placeholder="clientAgent" {...field} />
                  </FormControl>
                  <FormDescription>
                    Reference the agent&apos;s response:{" "}
                    {`{{${watchVariableName || "clientAgent"}.agentResponse.text}}`}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />
            {/* Model Selection Field */}
            <FormField
              control={form.control}
              name="model"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>AI Model</FormLabel>
                  <Select
                    onValueChange={field.onChange}
                    defaultValue={field.value}
                  >
                    <FormControl>
                      <SelectTrigger>
                        <SelectValue placeholder="Select an OpenRouter model" />
                      </SelectTrigger>
                    </FormControl>
                    <SelectContent>
                      {AVAILABLE_MODELS.map((model) => (
                        <SelectItem key={model} value={model}>
                          {model}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <FormDescription>
                    The model will be accessed via the OpenRouter service.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Prompt */}
            <FormField
              control={form.control}
              name="prompt"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Prompt / Task</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Orchestrate workflow execution and coordinate with service agents..."
                      {...field}
                      className="min-h-[100px] font-mono text-sm"
                    />
                  </FormControl>
                  <FormDescription>
                    Describe the task for the client agent. Can reference previous
                    steps with {`{{variableName}}`}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Enable Service Agent Tools */}
            <FormField
              control={form.control}
              name="enableServiceAgentTools"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                  <div className="space-y-0.5">
                    <FormLabel className="text-base">
                      Enable Service Agent Tools
                    </FormLabel>
                    <FormDescription>
                      <div>
                        Provide tools to discover and communicate with service agents via x402 protocol
                      </div>
                      {watchEnableServiceAgentTools && (
                        <div className="mt-2 text-xs">
                          <span className="font-semibold">
                            Available tools:
                          </span>{" "}
                          List Registry, Send Message, Get History, Confirm & Pay (5 tools)
                        </div>
                      )}
                    </FormDescription>
                  </div>
                  <FormControl>
                    <Switch
                      checked={field.value}
                      onCheckedChange={field.onChange}
                    />
                  </FormControl>
                </FormItem>
              )}
            />

            {/* System Prompt (Optional) */}
            <FormField
              control={form.control}
              name="systemPrompt"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>System Prompt (Optional)</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="You are a client agent orchestrator. You coordinate workflow execution and interact with service agents..."
                      {...field}
                      className="min-h-20 font-mono text-sm"
                    />
                  </FormControl>
                  <FormDescription>
                    Custom instructions for the client agent&apos;s behavior. Leave
                    empty for default.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Max Steps */}
            <FormField
              control={form.control}
              name="maxRetries"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Max Agentic Steps</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      min={1}
                      max={20}
                      {...field}
                      onChange={(e) => field.onChange(parseInt(e.target.value))}
                    />
                  </FormControl>
                  <FormDescription>
                    Maximum number of reasoning steps the agent can take (1-20).
                    Higher values allow more complex tasks.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Max Tokens */}
            <FormField
              control={form.control}
              name="maxTokens"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Max Tokens</FormLabel>
                  <FormControl>
                    <Input
                      type="number"
                      min={256}
                      max={8192}
                      {...field}
                      onChange={(e) => field.onChange(parseInt(e.target.value))}
                    />
                  </FormControl>
                  <FormDescription>
                    Maximum tokens for the response (256-8192). Lower values
                    reduce cost.
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            <DialogFooter className="mt-6">
              <Button
                type="button"
                variant="outline"
                onClick={() => onOpenChange(false)}
              >
                Cancel
              </Button>
              <Button type="submit">Save Agent</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};
