# Sets are broken down on the purchase order

Some items are ordered as a set but go into stock as separate products: a perfume bottle set arrives as caps, sprays, bottles and stickers. Such an item is broken down into parts, and each part is a purchase order item under the set. Only parts are received, so each one has an ordered quantity to receive against, and the path from a received item to its product stays the same for QC, batches and stock.

## Considered options

- **Add loose rows to the receipt.** Rejected: a loose row has no ordered quantity, so a shortage stays invisible and the set line never counts as received.
- **Register the set as a product with an assemblable type and a BOM.** Rejected: `assemblable` marks what we can produce, so sets would be offered for Production Orders, and the set would be a product that never holds stock.

## Consequences

- Anything that adds up an order must skip parts, because their price is already in the price of the set. Anything that checks what was received must skip sets.
- A breakdown is remembered by reading it from the latest order for the same set and supplier. A set ordered under a different name starts empty.
