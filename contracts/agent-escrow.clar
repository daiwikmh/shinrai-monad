;; Agent Escrow Contract
;; STX-based escrow for x402 payment protocol on Stacks
;; Escrow-only (no staking) - locks STX until arbiter releases or refunds

;; Constants
(define-constant ERR-NOT-ARBITER (err u100))
(define-constant ERR-NOT-CLIENT (err u101))
(define-constant ERR-ESCROW-NOT-FOUND (err u102))
(define-constant ERR-ESCROW-NOT-PENDING (err u103))
(define-constant ERR-ZERO-AMOUNT (err u104))
(define-constant ERR-TRANSFER-FAILED (err u105))

;; Escrow statuses
(define-constant STATUS-PENDING u0)
(define-constant STATUS-COMPLETED u1)
(define-constant STATUS-REFUNDED u2)

;; Data vars
(define-data-var arbiter principal tx-sender)
(define-data-var escrow-nonce uint u0)

;; Escrow storage
(define-map escrows
  uint
  {
    client: principal,
    agent: principal,
    amount: uint,
    status: uint,
    created-at: uint
  }
)

;; Read-only: get escrow by ID
(define-read-only (get-escrow (escrow-id uint))
  (map-get? escrows escrow-id)
)

;; Read-only: get escrow status
(define-read-only (get-escrow-status (escrow-id uint))
  (match (map-get? escrows escrow-id)
    entry (ok (get status entry))
    ERR-ESCROW-NOT-FOUND
  )
)

;; Read-only: get current arbiter
(define-read-only (get-arbiter)
  (var-get arbiter)
)

;; Read-only: get current nonce
(define-read-only (get-nonce)
  (var-get escrow-nonce)
)

;; Public: create escrow - client locks STX
(define-public (create-escrow (agent principal) (amount uint))
  (let
    (
      (escrow-id (var-get escrow-nonce))
    )
    (asserts! (> amount u0) ERR-ZERO-AMOUNT)
    ;; Transfer STX from client to contract
    (try! (stx-transfer? amount tx-sender (as-contract tx-sender)))
    ;; Store escrow
    (map-set escrows escrow-id
      {
        client: tx-sender,
        agent: agent,
        amount: amount,
        status: STATUS-PENDING,
        created-at: burn-block-height
      }
    )
    ;; Increment nonce
    (var-set escrow-nonce (+ escrow-id u1))
    (ok escrow-id)
  )
)

;; Public: complete escrow - arbiter releases funds to agent
(define-public (complete-escrow (escrow-id uint))
  (let
    (
      (entry (unwrap! (map-get? escrows escrow-id) ERR-ESCROW-NOT-FOUND))
    )
    (asserts! (is-eq tx-sender (var-get arbiter)) ERR-NOT-ARBITER)
    (asserts! (is-eq (get status entry) STATUS-PENDING) ERR-ESCROW-NOT-PENDING)
    ;; Transfer STX from contract to agent
    (try! (as-contract (stx-transfer? (get amount entry) tx-sender (get agent entry))))
    ;; Update status
    (map-set escrows escrow-id
      (merge entry { status: STATUS-COMPLETED })
    )
    (ok true)
  )
)

;; Public: refund escrow - arbiter returns funds to client
(define-public (refund-escrow (escrow-id uint))
  (let
    (
      (entry (unwrap! (map-get? escrows escrow-id) ERR-ESCROW-NOT-FOUND))
    )
    (asserts! (is-eq tx-sender (var-get arbiter)) ERR-NOT-ARBITER)
    (asserts! (is-eq (get status entry) STATUS-PENDING) ERR-ESCROW-NOT-PENDING)
    ;; Transfer STX from contract back to client
    (try! (as-contract (stx-transfer? (get amount entry) tx-sender (get client entry))))
    ;; Update status
    (map-set escrows escrow-id
      (merge entry { status: STATUS-REFUNDED })
    )
    (ok true)
  )
)

;; Public: update arbiter (only current arbiter can change)
(define-public (set-arbiter (new-arbiter principal))
  (begin
    (asserts! (is-eq tx-sender (var-get arbiter)) ERR-NOT-ARBITER)
    (var-set arbiter new-arbiter)
    (ok true)
  )
)
