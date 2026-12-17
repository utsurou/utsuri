# Utsuri

Utsuri is a payments operations application for online merchants.

**Payments** helps merchants track orders and recover from interrupted
requests without creating duplicate orders.

**Praxis** helps engineers verify software changes by connecting code
revisions, test results and independent reviews.

Utsuri is under development. The repository currently includes the product
requirements, engineering specifications and [development environment](docs/getting-started.md).

[Product requirements](docs/prd.md) · [Follow an order and its code review](docs/README.md#application-workflow) · [Preview the screens](docs/interface.md)

## Expected behavior

| When this happens | Utsuri should | How to verify it |
| --- | --- | --- |
| A merchant retries after the server saved an order but the response never arrived | **Payments** returns the original order | Compare the ID in PostgreSQL before the retry with the ID in the response. Confirm that the order count stays at one. |
| The merchant deliberately places an identical order | **Payments** creates a separate order | Submit with a fresh request key. Both IDs must open after a restart. |
| An approved change to the order screen gets a new commit | **Praxis** keeps the earlier review with its original revision | Compare the commit IDs. The replacement must have zero inherited approvals. |

An **Open** order confirms that the order was saved. Payment remains unconfirmed.

## Where Praxis came from

The idea for Praxis in Utsuri came from our earlier project,
[GunaPalanivel/Praxis](https://github.com/GunaPalanivel/Praxis).
The original Praxis evaluates the steps an agent takes to investigate
and resolve a simulated incident. In Utsuri, [change review](docs/change-review.md)
asks a related question. What did the reviewer test, on which commit,
and what did they observe?

## How are you using Utsuri?

If you use the design or build on it, choose **Issues → New issue → Share a use case**.
Tell us what you tried and what happened. This helps us decide what to
improve. Sharing is optional.

[Verification protocol](docs/acceptance.md) · [Contributing](CONTRIBUTING.md)

## License

Utsuri is licensed under [GPLv2 only](LICENSE.md).
