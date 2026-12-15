# Billing refund (#6) — decision & flow

Owner decision (2026-12-16): **Channel A — automatic refund via the Zarinpal
gateway API**. No manual payout, no account credit. The payer requests; a
human approves; only then does the system call the gateway.

## Flow

1. `POST /api/v1/billing/refunds` (payer, own payment) creates a
   `RefundRequest` in `pending_review` with the full payment amount.
2. `POST /api/v1/billing/admin/refunds/:id/reject` (platform_admin; reason
   mandatory) or `.../approve`. Approval re-checks eligibility, atomically
   claims `pending_review → processing` (`updateMany`), and calls the gateway
   exactly once. Re-approving a `refunded` request is an idempotent no-op.
3. Gateway success (`processing → refunded` transaction): `Payment.status =
   refunded`, linked `Subscription.status = canceled` (entitlement checks
   only honor `active` subscriptions, so quotas drop to the free tier
   immediately), `gatewayRefundRef` stored on the request.
4. Gateway failure: request → `failed`; Payment/Subscription unchanged.
   The payer may submit a new request after a `failed`/`rejected` one;
   `pending_review`/`approved`/`processing`/`refunded` block duplicates.

Status is visible to the payer via `GET /billing/refunds` (and the billing
page panel) and to support via `GET /billing/admin/refunds` (admin page
`/admin/refunds`). There is no separate support role in Novis; support =
`platform_admin` for now.

## Eligibility (checked at request AND at approval)

- Payment `status = paid` (anchor `paidAt = Payment.updatedAt` while paid —
  there is no `paid_at` column and the row is untouched between settle and
  refund; the receipt uses the same anchor).
- `now − paidAt ≤ 7 days` (inclusive).
- No meaningful use after payment by the beneficiary, auditable from
  existing models: user chat messages, usage-quota consumption
  (`aiQuestionsUsed > 0` with `updatedAt > paidAt`), exam attempts, or study
  sessions started after `paidAt`. Same calendar-day free-tier questions
  consumed exactly at/before payment do not by themselves block a refund
  only if no signal exists strictly after `paidAt`.

## Gateway integration

`PaymentGateway.refundPayment` — ZarinPal impl:
`POST {apiBase}/pg/v4/payment/refund.json` with
`Authorization: Bearer ZARINPAL_ACCESS_TOKEN`, body
`{merchant_id, authority}`. Per the official docs
(https://next.zarinpal.com/paymentGateway/other/#refund) this refunds the
whole verified transaction to the payer's source account and returns
`data.ref_id`. The returned `iban` is financial PII and is **never stored or
logged**; only `code`/`ref_id` are persisted. The fake gateway implements
`refundPayment` for non-prod/test only; production still hard-fails on
`PAYMENT_PROVIDER=fake` (boot validation unchanged).

## Merchant prerequisite

The merchant must issue a personal access token in the ZarinPal panel
(active sessions → personal access tokens) and set `ZARINPAL_ACCESS_TOKEN`.
Until then checkout works but refunds fail closed with
`GATEWAY_UNAVAILABLE` and the request is marked `failed` (retryable via a new
request once configured). The live sandbox refund call shape has not been
exercised against a real merchant in this change — verify in sandbox before
production enablement.
