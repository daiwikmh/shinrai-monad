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
  serviceName: z.string().min(1, { message: "Service name is required" }),
  serviceDescription: z.string().min(1, { message: "Service description is required" }),
  serviceTools: z.string().min(1, { message: "Service tools description is required" }),
  paymentRequired: z.boolean(),
  paymentAmount: z.number().min(0).max(1000000),
  requireStake: z.boolean(),
  stakeAmount: z.number().min(0.1).max(10000),
  systemPrompt: z.string().optional(),
  maxRetries: z.number().min(1).max(20),
  maxTokens: z.number().min(256).max(8192),
  registerToRegistry: z.boolean(),
});

export type ServiceAgentFormValues = z.infer<typeof formSchema>;

interface Props {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onSubmit: (values: z.infer<typeof formSchema>) => void;
  defaultValues?: Partial<ServiceAgentFormValues>;
}

export const ServiceAgentDialog = ({
  open,
  onOpenChange,
  onSubmit,
  defaultValues = {},
}: Props) => {
  const form = useForm<ServiceAgentFormValues>({
    resolver: zodResolver(formSchema),
    defaultValues: {
      variableName: defaultValues.variableName ?? "",
      serviceName: defaultValues.serviceName ?? "",
      serviceDescription: defaultValues.serviceDescription ?? "",
      serviceTools: defaultValues.serviceTools ?? "",
      model: defaultValues.model ?? AVAILABLE_MODELS[0],
      paymentRequired: defaultValues.paymentRequired ?? false,
      paymentAmount: defaultValues.paymentAmount ?? 0,
      requireStake: defaultValues.requireStake ?? false,
      stakeAmount: defaultValues.stakeAmount ?? 0.1,
      systemPrompt: defaultValues.systemPrompt ?? "",
      maxRetries: defaultValues.maxRetries ?? 5,
      maxTokens: defaultValues.maxTokens ?? 4096,
      registerToRegistry: defaultValues.registerToRegistry ?? false,
    },
  });

  const watchVariableName =
    useWatch({
      control: form.control,
      name: "variableName",
    }) || "serviceAgent";

  const watchPaymentRequired = useWatch({
    control: form.control,
    name: "paymentRequired",
  });

  const watchRequireStake = useWatch({
    control: form.control,
    name: "requireStake",
  });

  const handleSubmit = (values: z.infer<typeof formSchema>) => {
    onSubmit(values);
    onOpenChange(false);
  };

  useEffect(() => {
    if (open) {
      form.reset({
        variableName: defaultValues.variableName ?? "",
        serviceName: defaultValues.serviceName ?? "",
        serviceDescription: defaultValues.serviceDescription ?? "",
        serviceTools: defaultValues.serviceTools ?? "",
        model: defaultValues.model ?? AVAILABLE_MODELS[0],
        paymentRequired: defaultValues.paymentRequired ?? false,
        paymentAmount: defaultValues.paymentAmount ?? 0,
        requireStake: defaultValues.requireStake ?? false,
        stakeAmount: defaultValues.stakeAmount ?? 0.1,
        systemPrompt: defaultValues.systemPrompt ?? "",
        maxRetries: defaultValues.maxRetries ?? 5,
        maxTokens: defaultValues.maxTokens ?? 4096,
        registerToRegistry: defaultValues.registerToRegistry ?? false,
      });
    }
  }, [form, open, defaultValues]);

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Service Agent Configuration</DialogTitle>
          <DialogDescription>
            Configure a provider-side service agent. Expose paid services with x402 payment protocol.
            Services can be registered to the global agent registry for discovery.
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
                    <Input placeholder="serviceAgent" {...field} />
                  </FormControl>
                  <FormDescription>
                    Reference the service response:{" "}
                    {`{{${watchVariableName || "serviceAgent"}.serviceResponse.text}}`}
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Service Name */}
            <FormField
              control={form.control}
              name="serviceName"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Service Name</FormLabel>
                  <FormControl>
                    <Input placeholder="Data Analysis Service" {...field} />
                  </FormControl>
                  <FormDescription>
                    Public name of the service displayed in the registry
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Service Description */}
            <FormField
              control={form.control}
              name="serviceDescription"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Service Description</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="Provides advanced data analysis and visualization services..."
                      {...field}
                      className="min-h-20 font-mono text-sm"
                    />
                  </FormControl>
                  <FormDescription>
                    Description of what this service provides
                  </FormDescription>
                  <FormMessage />
                </FormItem>
              )}
            />

            {/* Service Tools */}
            <FormField
              control={form.control}
              name="serviceTools"
              render={({ field }) => (
                <FormItem>
                  <FormLabel>Available Tools/APIs</FormLabel>
                  <FormControl>
                    <Textarea
                      placeholder="analyze_data, generate_report, create_visualization"
                      {...field}
                      className="min-h-20 font-mono text-sm"
                    />
                  </FormControl>
                  <FormDescription>
                    Comma-separated list of tools/APIs this service exposes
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

            {/* Payment Required Switch */}
            <FormField
              control={form.control}
              name="paymentRequired"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                  <div className="space-y-0.5">
                    <FormLabel className="text-base">
                      x402 Payment Required
                    </FormLabel>
                    <FormDescription>
                      <div>
                        Gate this service behind x402 payment protocol.
                        Requires payment before execution.
                      </div>
                      {watchPaymentRequired && (
                        <div className="mt-2 text-xs text-orange-600">
                          <span className="font-semibold">
                            Payment Gateway Active
                          </span>{" "}
                          - Service will challenge clients with 402 Payment Required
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

            {/* Payment Amount */}
            {watchPaymentRequired && (
              <FormField
                control={form.control}
                name="paymentAmount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Payment Amount (USDC)</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={0}
                        max={1000000}
                        step={0.01}
                        placeholder="0.05"
                        {...field}
                        onChange={(e) => field.onChange(parseFloat(e.target.value))}
                      />
                    </FormControl>
                    <FormDescription>
                      Amount in USDC required per service call
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            {/* Require Stake Switch */}
            <FormField
              control={form.control}
              name="requireStake"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                  <div className="space-y-0.5">
                    <FormLabel className="text-base">
                      Deposit Stake (AgentStaking)
                    </FormLabel>
                    <FormDescription>
                      <div>
                        Deposit USDC stake to become a verified service agent.
                        Stake provides trust and enables escrow-based payments.
                      </div>
                      {watchRequireStake && (
                        <div className="mt-2 text-xs text-blue-600">
                          <span className="font-semibold">
                            Stake will be deposited on-chain
                          </span>{" "}
                          - Minimum {0.1} USDC required. Stake can be withdrawn after 7-day timelock.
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

            {/* Stake Amount */}
            {watchRequireStake && (
              <FormField
                control={form.control}
                name="stakeAmount"
                render={({ field }) => (
                  <FormItem>
                    <FormLabel>Stake Amount (USDC)</FormLabel>
                    <FormControl>
                      <Input
                        type="number"
                        min={0.1}
                        max={10000}
                        step={0.1}
                        placeholder="0.1"
                        {...field}
                        onChange={(e) => field.onChange(parseFloat(e.target.value))}
                      />
                    </FormControl>
                    <FormDescription>
                      Stake amount in USDC (minimum 0.1 USDC). Higher stake increases trust.
                    </FormDescription>
                    <FormMessage />
                  </FormItem>
                )}
              />
            )}

            {/* Register to Registry */}
            <FormField
              control={form.control}
              name="registerToRegistry"
              render={({ field }) => (
                <FormItem className="flex flex-row items-center justify-between rounded-lg border p-4">
                  <div className="space-y-0.5">
                    <FormLabel className="text-base">
                      Register to Global Registry
                    </FormLabel>
                    <FormDescription>
                      Make this service discoverable by client agents through the global registry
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
                      placeholder="You are a service provider agent. Execute the requested service after verifying payment..."
                      {...field}
                      className="min-h-20 font-mono text-sm"
                    />
                  </FormControl>
                  <FormDescription>
                    Custom instructions for the service agent&apos;s behavior. Leave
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
                    Maximum tokens for the response (256-8192).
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
              <Button type="submit">Save Service Agent</Button>
            </DialogFooter>
          </form>
        </Form>
      </DialogContent>
    </Dialog>
  );
};
