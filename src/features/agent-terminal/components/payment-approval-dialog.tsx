"use client";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Badge } from "@/components/ui/badge";
import { CreditCardIcon, ShieldCheckIcon, AlertTriangleIcon } from "lucide-react";
import type { PaymentRequirements } from "./agent-terminal";

type Props = {
  paymentRequirements: PaymentRequirements;
  onApprove: () => void;
  onCancel: () => void;
};

export function PaymentApprovalDialog({ paymentRequirements, onApprove, onCancel }: Props) {
  const amountSTX = (parseInt(paymentRequirements.amount) / 1_000_000).toFixed(6);

  return (
    <Dialog open={true} onOpenChange={(open) => !open && onCancel()}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CreditCardIcon className="h-5 w-5" />
            Payment Required
          </DialogTitle>
          <DialogDescription>
            The service agent is requesting payment to proceed.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4 py-4">
          {/* Service Info */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Service</span>
              <span className="text-sm">{(paymentRequirements.extra?.serviceName as string) || "Service"}</span>
            </div>
            {paymentRequirements.extra?.description && (
              <p className="text-sm text-muted-foreground">{paymentRequirements.extra.description as string}</p>
            )}
          </div>

          {/* Payment Amount */}
          <div className="rounded-lg bg-muted p-4 space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium">Amount</span>
              <div className="flex items-center gap-2">
                <span className="text-2xl font-bold">
                  {amountSTX}
                </span>
                <Badge variant="secondary">STX</Badge>
              </div>
            </div>
            <div className="flex items-center justify-between text-xs text-muted-foreground">
              <span>Network</span>
              <span>Stacks Testnet</span>
            </div>
          </div>

          {/* Payment Address */}
          <div className="space-y-1">
            <span className="text-xs font-medium text-muted-foreground">
              Stacks Address
            </span>
            <code className="block text-xs bg-muted px-2 py-1 rounded break-all">
              {paymentRequirements.payTo}
            </code>
          </div>

          {/* Security Notice */}
          <div className="flex items-start gap-2 text-xs text-muted-foreground bg-muted/50 p-3 rounded-lg">
            <ShieldCheckIcon className="h-4 w-4 mt-0.5 shrink-0 text-green-500" />
            <p>
              This payment uses the x402-stacks protocol. Your signature authorizes an STX transfer
              to the service agent's wallet on Stacks Testnet.
            </p>
          </div>

          {/* Warning */}
          <div className="flex items-start gap-2 text-xs text-amber-600 dark:text-amber-500 bg-amber-50 dark:bg-amber-950/20 p-3 rounded-lg">
            <AlertTriangleIcon className="h-4 w-4 mt-0.5 shrink-0" />
            <p>
              This will execute a real payment on Stacks Testnet. The transaction
              will be processed using the x402-stacks payment protocol.
            </p>
          </div>
        </div>

        <DialogFooter className="flex-col sm:flex-row gap-2">
          <Button variant="outline" onClick={onCancel} className="w-full sm:w-auto">
            Cancel
          </Button>
          <Button onClick={onApprove} className="w-full sm:w-auto">
            Approve Payment
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
