# Application

The [application design](../../../docs/engineering.md) separates order
transactions from change reviews within one Spring Boot process. Permission
to review code grants no access to merchant orders.

Use the [access rules](../../../docs/identity-access.md) for request checks
and the [data model](../../../docs/data-model.md) for transaction boundaries.

[Order API](../../../docs/orders.md) · [Review decisions](../../../docs/change-review.md) · [Spring Boot package layout](https://docs.spring.io/spring-boot/reference/using/structuring-your-code.html)
