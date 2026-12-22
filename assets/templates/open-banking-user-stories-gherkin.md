# Open Banking Payment Initiation: User Stories with Gherkin Acceptance Criteria
Payments Training Hub template. Adapt before use; check current scheme and API standards.

## Story 1: Initiate a payment
As a customer, I want to authorise a payment from my bank account so that the merchant is paid without card details.
```gherkin
Scenario: Successful authorisation
  Given the customer has consented to the payment amount and payee
  When the customer completes strong customer authentication
  Then the payment status becomes AcceptedSettlementInProcess
  And the merchant receives a status callback with the payment id
Scenario: Duplicate submission
  Given a payment was created with idempotency key K
  When the same request is retried with key K
  Then the original payment is returned and no second debit occurs
```
## Story 2: Status and refund
Cover status polling vs webhooks, refund linkage to the original payment, and error codes for rejected consent.
