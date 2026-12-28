# Purchase order items need a product only when received

Buying something for the first time used to require registering its product before the order could be written. A purchase order item may now name an Unregistered Item instead, and gets its product by being registered or assigned before its first receipt. Every received item therefore still has a product, so QC, batches, stock and stock cards never have to handle a missing one.

## Considered options

- **Choose the product at QC approval, when stock is created.** Rejected: QC records results differently per product type, and the default receiving location comes from the product type too.
- **Create a placeholder product at ordering.** Rejected: it fills the product list with entries that have no real SKU, and assigning to an existing product would mean merging two products.

## Consequences

- The product is locked after the first receipt, because QC results, batches and stock refer to it from then on.
- Receipts identify the purchase order item, not the product: two items on one order can end up with the same product.
- Assigning never converts units. A product counted in another unit is refused, because converting would rewrite the ordered quantity and price.
