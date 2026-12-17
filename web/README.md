# Web interface

The planned React interface will share an origin with the Spring Boot application.
See the [screen layouts](../docs/interface.md) and
[session contract](../docs/identity-access.md) for routes and failure states.

- The [order screen](../docs/orders.md#merchant-screens) must preserve the
  submitted values and key for **Retry**. Starting another purchase needs a
  fresh key even when the details match.
- The [review screen](../docs/change-review.md) must show the commit beside
  each decision so a reviewer can distinguish history from current approval.

Both forms need labeled controls, predictable keyboard focus and accessible
status messages. The [verification protocol](../docs/acceptance.md) describes
what to compare with the browser display.
