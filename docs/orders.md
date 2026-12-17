# Payments · Order creation and retries

[System specification](README.md) · [Architecture](engineering.md) · [Acceptance checks](acceptance.md)

The proposed API records an order. A retry must recover the original ID
even when the browser never received the first response.

## Merchant screens

At `/merchant/orders/new`, [sign in](identity-access.md) and enter **₹1,200** and **Test entitlement**.
Convert the amount to **120000** integer paise without floating-point rounding.
Select **Create order**. Show a pending status and retain the submitted
values and request key. If the response is lost, offer **Retry**. Keep
labels, keyboard focus and status messages accessible throughout the form.

Open `/merchant/orders/{id}` directly after a restart. Show the saved ID,
description, ₹1,200 and **Open**. An intentional new submission uses a new
key even when the buyer requests the same item.

## Validate the submission

The [order form](interface.md#payments) accepts decimal rupees with at most
two fractional digits. Convert the two parts as integers. For example,
`1200.05` becomes `120005` paise. Reject extra precision instead of rounding.

| Field | Proposed rule |
| --- | --- |
| `amountMinor` | Integer JSON number from 100 paise through the [largest safe JavaScript integer](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Global_Objects/Number/MAX_SAFE_INTEGER). The ₹1 minimum follows the [INR order reference](https://razorpay.com/docs/api/orders/create). |
| `currency` | Exactly `INR`. |
| `description` | String with nonempty content after trimming surrounding whitespace. Keep case and internal spaces. |
| `Idempotency-Key` | One nonempty, case-sensitive key without whitespace. Generate a fresh random UUID for a new purchase. The fixed key below is for an isolated test. |

Validate on the server before saving. Return `400` for missing or invalid
fields, malformed JSON or unsupported fields. For example,
`{"code":"invalid_amount","field":"amountMinor"}` identifies the input to
correct. Invalid requests reserve no key and write no order. On a definite
`400` for the first attempt, clear its marker and unlock the form for
correction. A rejected retry cannot rule out an earlier commit. If an
earlier outcome is unknown, keep the original key and check for a result.

## Create an order

This fixture omits the session cookie and CSRF token. The browser must
send both using the configured same-origin session and CSRF protection.

```http
POST /orders
Content-Type: application/json
Idempotency-Key: first-test-order

{"amountMinor":120000,"currency":"INR","description":"Test entitlement"}
```

Derive the merchant and actor from the authenticated session. Scope the
request key to **merchant, actor and key together**. Enforce that combination
with a [database uniqueness constraint](https://www.postgresql.org/docs/current/ddl-constraints.html).
Save the order and the result of creating it in one transaction. Compare
the integer amount, currency and trimmed description when a key is reused.
Keep the [saved result](data-model.md#order-transaction) for the life of
the order. Do not infer a retry by searching for a matching amount.

| Same operator and merchant | Required response | Committed state |
| --- | --- | --- |
| First valid submission | `201` with `{"id":"<order-id>"}` | One order with status `open` and its create result |
| Same key and input, including concurrent requests | Each returns `201` with the same ID | One matching order |
| Same key with a different valid amount or description | `409` with `{"code":"key_conflict"}` | Original order and result unchanged |
| Fresh key with identical details | `201` with a different ID | Both intentional orders can be reopened |
| Signed-in browser without a valid CSRF token | Denied | Zero new orders |

```mermaid
sequenceDiagram
    participant UI as Merchant browser
    participant App as Payments
    participant DB as PostgreSQL
    participant Test as Independent check
    UI->>App: POST /orders with first-test-order
    App->>DB: Save order and result together
    DB-->>App: Commit confirmed
    App--xUI: Response lost after commit
    Test->>DB: Read ID through a separate connection
    DB-->>Test: Original ID and one row
    UI->>App: Retry with the same key and input
    App->>DB: Read saved result for this merchant and actor
    DB-->>App: Original ID
    App-->>UI: 201 with original ID
```

## Recover an interrupted create

Before sending, store just the pending key under the [recovery scope](identity-access.md#browser-session)
in [sessionStorage](https://developer.mozilla.org/en-US/docs/Web/API/Window/sessionStorage).
Keep the submitted body in memory. If the marker cannot be saved, stop
before sending. Keep one unresolved submission per scope in this tab.

| Situation | Operator action and server result |
| --- | --- |
| No response, original page still open | **Retry** sends the unchanged body and original key. Keep the form locked while pending. |
| Page reload or session expiry | After the same operator signs in, call `GET /orders/by-key` with the saved `Idempotency-Key` header. A `200` with `{"id":"<order-id>"}` opens that order without another create. |
| Lookup returns `404` | The first request may still commit. Offer both **Check again** and **Re-enter details**. The first repeats only the lookup. The second opens a form tied to the saved key. |
| Different actor or merchant signs in | Never send the previous scope's key or display its form. Discard late responses for an inactive scope. |
| Lookup fails or a write returns `409` | Preserve the key. Show an unresolved result or a conflict and offer a lookup. Never silently start a different purchase. |

After a reload the browser has lost the request body. Ask the operator
to re-enter and confirm the original amount and description. Only an
explicit **Retry** sends `POST /orders` with the saved key. Never send it
on reload, on lookup or on opening the form. If the operator cannot
confirm the terms, keep the key and offer another lookup.

The first transaction to commit determines the saved terms. A concurrent
submission with matching terms returns that ID. Different terms return
`409` for the losing submission. A key alone cannot prove the contents
of a request that never reached the server.

The lookup requires the same merchant and actor as the create. Missing or
malformed keys return `400`. Never put the key in a URL. Clear the marker
after the correct detail page loads. **Create another order** then starts
with a new key. Closing the tab or clearing storage can lose the marker.
Automatic recovery across tabs or devices is outside this contract.

## Read an order

For the owning merchant, `GET /orders/{id}` returns JSON with `id`,
`description`, `amountMinor`, `currency` and `status`. The test order has
`amountMinor` equal to `120000`, currency `INR` and status `open`.

A different merchant must get `404` both for this order and a missing ID.
Signed-out users and reviewers with engineering access alone must see no order
data. A reviewer without merchant access cannot create an order, even with
a valid CSRF token. Revoking merchant access must prevent both reading and
creating orders. Verify that denied writes leave no new rows.

The [Stripe idempotency reference](https://docs.stripe.com/api/idempotent_requests)
explains the retry pattern. The status codes and request scope above are
Utsuri’s contract.

See [React input handling](https://react.dev/reference/react-dom/components/input)
and [Spring Security CSRF protection](https://docs.spring.io/spring-security/reference/servlet/exploits/csrf.html)
for the browser and server mechanisms.
