/**
 * x402 Stacks Payment Library
 * Barrel export for all x402-stacks functionality
 */

export {
  // Core payment functions
  loadAccountFromWorkflow,
  createPaymentAxiosForWorkflow,
  verifyAndSettlePayment,
  verifyPayment,
  settlePayment,
  // Re-exported from x402-stacks
  generateKeypair,
  STXtoMicroSTX,
  microSTXtoSTX,
  getExplorerURL,
  privateKeyToAccount,
  createPaymentClient,
  encodePaymentPayload,
  decodePaymentRequired,
  decodePaymentResponse,
  createVerifier,
  STACKS_NETWORKS,
} from "./stacks-payment";

export type {
  PaymentRequirementsV2,
  PaymentPayloadV2,
  VerifyResponseV2,
  SettlementResponseV2,
  StacksAccount,
} from "./stacks-payment";

export {
  createEscrow,
  completeEscrow,
  refundEscrow,
  getEscrow,
} from "./stacks-escrow";
