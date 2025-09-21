;; Private Enterprise Payment Network Smart Contract
;; A secure payment network for enterprise use with admin controls and transaction tracking

;; Constants
(define-constant CONTRACT_OWNER tx-sender)
(define-constant ERR_UNAUTHORIZED (err u100))
(define-constant ERR_INSUFFICIENT_BALANCE (err u101))
(define-constant ERR_INVALID_AMOUNT (err u102))
(define-constant ERR_ACCOUNT_NOT_FOUND (err u103))
(define-constant ERR_ACCOUNT_FROZEN (err u104))
(define-constant ERR_DUPLICATE_NONCE (err u105))
(define-constant ERR_INVALID_NONCE (err u106))
(define-constant ERR_TRANSACTION_FAILED (err u107))

;; Data Variables
(define-data-var contract-active bool true)
(define-data-var total-supply uint u0)
(define-data-var transaction-counter uint u0)

;; Data Maps
(define-map account-balances principal uint)
(define-map account-status principal bool) ;; true = active, false = frozen
(define-map account-nonces principal uint) ;; For replay protection
(define-map authorized-admins principal bool)
(define-map transaction-history 
  uint 
  {
    from: principal,
    to: principal,
    amount: uint,
    timestamp: uint,
    tx-id: uint,
    memo: (string-ascii 256)
  }
)

;; Initialize contract owner as admin
(map-set authorized-admins CONTRACT_OWNER true)

;; Admin Functions
(define-public (add-admin (admin principal))
  (begin
    (asserts! (is-admin tx-sender) ERR_UNAUTHORIZED)
    (ok (map-set authorized-admins admin true))
  )
)

(define-public (remove-admin (admin principal))
  (begin
    (asserts! (is-admin tx-sender) ERR_UNAUTHORIZED)
    (asserts! (not (is-eq admin CONTRACT_OWNER)) ERR_UNAUTHORIZED)
    (ok (map-set authorized-admins admin false))
  )
)

(define-public (toggle-contract-status)
  (begin
    (asserts! (is-admin tx-sender) ERR_UNAUTHORIZED)
    (var-set contract-active (not (var-get contract-active)))
    (ok (var-get contract-active))
  )
)

(define-public (freeze-account (account principal))
  (begin
    (asserts! (is-admin tx-sender) ERR_UNAUTHORIZED)
    (map-set account-status account false)
    (ok true)
  )
)

(define-public (unfreeze-account (account principal))
  (begin
    (asserts! (is-admin tx-sender) ERR_UNAUTHORIZED)
    (map-set account-status account true)
    (ok true)
  )
)

;; Account Management
(define-public (create-account (account principal) (initial-balance uint))
  (begin
    (asserts! (is-admin tx-sender) ERR_UNAUTHORIZED)
    (asserts! (var-get contract-active) ERR_UNAUTHORIZED)
    (map-set account-balances account initial-balance)
    (map-set account-status account true)
    (map-set account-nonces account u0)
    (var-set total-supply (+ (var-get total-supply) initial-balance))
    (ok true)
  )
)

(define-public (mint-tokens (to principal) (amount uint))
  (begin
    (asserts! (is-admin tx-sender) ERR_UNAUTHORIZED)
    (asserts! (> amount u0) ERR_INVALID_AMOUNT)
    (asserts! (var-get contract-active) ERR_UNAUTHORIZED)
    (asserts! (is-account-active to) ERR_ACCOUNT_FROZEN)
    
    (let ((current-balance (get-balance to)))
      (map-set account-balances to (+ current-balance amount))
      (var-set total-supply (+ (var-get total-supply) amount))
      (ok true)
    )
  )
)

(define-public (burn-tokens (from principal) (amount uint))
  (begin
    (asserts! (is-admin tx-sender) ERR_UNAUTHORIZED)
    (asserts! (> amount u0) ERR_INVALID_AMOUNT)
    (asserts! (var-get contract-active) ERR_UNAUTHORIZED)
    
    (let ((current-balance (get-balance from)))
      (asserts! (>= current-balance amount) ERR_INSUFFICIENT_BALANCE)
      (map-set account-balances from (- current-balance amount))
      (var-set total-supply (- (var-get total-supply) amount))
      (ok true)
    )
  )
)

;; Payment Functions
(define-public (transfer (to principal) (amount uint) (memo (string-ascii 256)))
  (begin
    (asserts! (var-get contract-active) ERR_UNAUTHORIZED)
    (asserts! (> amount u0) ERR_INVALID_AMOUNT)
    (asserts! (is-account-active tx-sender) ERR_ACCOUNT_FROZEN)
    (asserts! (is-account-active to) ERR_ACCOUNT_FROZEN)
    
    (let (
      (sender-balance (get-balance tx-sender))
      (recipient-balance (get-balance to))
      (tx-id (+ (var-get transaction-counter) u1))
    )
      (asserts! (>= sender-balance amount) ERR_INSUFFICIENT_BALANCE)
      
      ;; Update balances
      (map-set account-balances tx-sender (- sender-balance amount))
      (map-set account-balances to (+ recipient-balance amount))
      
      ;; Record transaction
      (map-set transaction-history tx-id {
        from: tx-sender,
        to: to,
        amount: amount,
        timestamp: tx-id,
        tx-id: tx-id,
        memo: memo
      })
      
      (var-set transaction-counter tx-id)
      (ok tx-id)
    )
  )
)

(define-public (transfer-with-nonce 
  (to principal) 
  (amount uint) 
  (nonce uint) 
  (memo (string-ascii 256))
)
  (begin
    (asserts! (var-get contract-active) ERR_UNAUTHORIZED)
    (asserts! (> amount u0) ERR_INVALID_AMOUNT)
    (asserts! (is-account-active tx-sender) ERR_ACCOUNT_FROZEN)
    (asserts! (is-account-active to) ERR_ACCOUNT_FROZEN)
    
    (let (
      (current-nonce (get-nonce tx-sender))
      (sender-balance (get-balance tx-sender))
      (recipient-balance (get-balance to))
      (tx-id (+ (var-get transaction-counter) u1))
    )
      (asserts! (is-eq nonce (+ current-nonce u1)) ERR_INVALID_NONCE)
      (asserts! (>= sender-balance amount) ERR_INSUFFICIENT_BALANCE)
      
      ;; Update nonce
      (map-set account-nonces tx-sender nonce)
      
      ;; Update balances
      (map-set account-balances tx-sender (- sender-balance amount))
      (map-set account-balances to (+ recipient-balance amount))
      
      ;; Record transaction
      (map-set transaction-history tx-id {
        from: tx-sender,
        to: to,
        amount: amount,
        timestamp: tx-id,
        tx-id: tx-id,
        memo: memo
      })
      
      (var-set transaction-counter tx-id)
      (ok tx-id)
    )
  )
)

(define-public (batch-transfer 
  (recipients (list 10 {to: principal, amount: uint}))
  (memo (string-ascii 256))
)
  (begin
    (asserts! (var-get contract-active) ERR_UNAUTHORIZED)
    (asserts! (is-account-active tx-sender) ERR_ACCOUNT_FROZEN)
    
    (let (
      (total-amount (fold + (map get-amount recipients) u0))
      (sender-balance (get-balance tx-sender))
    )
      (asserts! (>= sender-balance total-amount) ERR_INSUFFICIENT_BALANCE)
      
      ;; Process all transfers
      (ok (map process-single-transfer recipients))
    )
  )
)

;; Read-only Functions
(define-read-only (get-balance (account principal))
  (default-to u0 (map-get? account-balances account))
)

(define-read-only (get-nonce (account principal))
  (default-to u0 (map-get? account-nonces account))
)

(define-read-only (is-account-active (account principal))
  (default-to false (map-get? account-status account))
)

(define-read-only (is-admin (account principal))
  (default-to false (map-get? authorized-admins account))
)

(define-read-only (get-contract-info)
  {
    active: (var-get contract-active),
    total-supply: (var-get total-supply),
    transaction-count: (var-get transaction-counter),
    owner: CONTRACT_OWNER
  }
)

(define-read-only (get-transaction (tx-id uint))
  (map-get? transaction-history tx-id)
)

(define-read-only (get-account-info (account principal))
  {
    balance: (get-balance account),
    nonce: (get-nonce account),
    active: (is-account-active account),
    is-admin: (is-admin account)
  }
)

;; Private Helper Functions
(define-private (get-amount (recipient {to: principal, amount: uint}))
  (get amount recipient)
)

(define-private (process-single-transfer (recipient {to: principal, amount: uint}))
  (let (
    (to-addr (get to recipient))
    (amount (get amount recipient))
    (current-balance (get-balance to-addr))
    (tx-id (+ (var-get transaction-counter) u1))
  )
    (if (is-account-active to-addr)
      (begin
        (map-set account-balances to-addr (+ current-balance amount))
        (map-set transaction-history tx-id {
          from: tx-sender,
          to: to-addr,
          amount: amount,
          timestamp: tx-id,
          tx-id: tx-id,
          memo: "Batch Transfer"
        })
        (var-set transaction-counter tx-id)
        true
      )
      false
    )
  )
)

;; Emergency Functions
(define-public (emergency-pause)
  (begin
    (asserts! (is-eq tx-sender CONTRACT_OWNER) ERR_UNAUTHORIZED)
    (var-set contract-active false)
    (ok true)
  )
)

(define-public (emergency-drain (to principal))
  (begin
    (asserts! (is-eq tx-sender CONTRACT_OWNER) ERR_UNAUTHORIZED)
    (asserts! (not (var-get contract-active)) ERR_UNAUTHORIZED)
    (let ((contract-balance (get-balance (as-contract tx-sender))))
      (and (> contract-balance u0)
        (map-set account-balances (as-contract tx-sender) u0)
        (map-set account-balances to contract-balance)
      )
    )
    (ok true)
  )
)