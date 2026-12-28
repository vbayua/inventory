# Inventory Context

Glossary for purchasing. Terms only; no implementation details. Production terms are in `.notes/plan/CONTEXT.md`.

## Purchasing

**Purchase Order Item**:
One line of a purchase order: what is ordered, how much, and at what price. It is a registered product, an Unregistered Item, or a Set.
_Avoid_: PO product

**Unregistered Item**:
A purchase order item that names what is ordered but has no product yet. It carries a name, a unit and optionally an Expected Product Type. It can be ordered, but not received.
_Avoid_: custom item, manual item, unknown product

**Expected Product Type**:
The product type the buyer believes an Unregistered Item will have. A guess that can be corrected, not a fact about the product.

**Register**:
Create a new product from an Unregistered Item.
_Avoid_: convert, promote

**Assign**:
Point an Unregistered Item at a product that already exists, so that it is received as that product.
_Avoid_: link (a product is linked to a supplier), merge, match

**Set**:
A purchase order item that arrives as several products. It carries the ordered quantity and price, and is received only through its Parts.
_Avoid_: bundle, kit, package

**Part**:
One of the products a Set arrives as, with its own quantity. It is itself a purchase order item, so it can be an Unregistered Item.
_Avoid_: component (a production material), child item

**Break down**:
List the Parts of a purchase order item, which makes it a Set.
_Avoid_: split, explode, disassemble
