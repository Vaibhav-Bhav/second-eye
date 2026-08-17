# Schema & architecture decisions — v1.1 review pass

These 9 items were flagged as contradictions/gaps between BRD, PRD, DDD, and
API_Design.docx during the pre-build review. Resolutions below are final —
implemented in `supabase/migrations/0001_init_schema.sql`. Don't re-litigate
without a reason.

1. **Soft-delete + unique constraints.** `users.email`, `categories.category_name`,
   `brands.brand_name`, `products.model_number`, `product_variants.sku` now use
   partial unique indexes (`WHERE deleted_at IS NULL`) instead of plain UNIQUE.
   Otherwise archiving a record permanently blocks that email/name/SKU from
   ever being reused.

2. **`inventory_transactions` FK typo.** The DDD pointed the FK at a table
   called `inventory`, which doesn't exist — it should be `branch_inventory`.
   Column renamed to `branch_inventory_id`, FK fixed.

3. **`frame_size` is nullable.** Not every product has meaningful sizing
   (e.g. one-size sunglasses). NULL means "not applicable," handled in the
   frontend filter UI rather than forcing a fake "Standard" value into every
   row.

4. **Inventory transaction types + direction.** `transaction_type` is now a
   proper enum with all 7 PRD-listed types (STOCK_RECEIVED, ONLINE_SALE,
   OFFLINE_SALE, ADJUSTMENT_INCREASE, ADJUSTMENT_DECREASE, TRANSFER_OUT,
   TRANSFER_IN). `quantity` stays positive-only; direction is derived from
   `transaction_type` inside the `apply_inventory_transaction()` DB trigger —
   not duplicated in application code. Stock can't go negative because
   `branch_inventory.available_quantity`'s CHECK constraint rejects the
   whole transaction (including the INSERT) if it would. This is enforced at
   the database level specifically so the flow can't be bypassed by a bug in
   the API layer.

5. **No refund status.** Confirmed with the owner: exchange-only, no cash
   refunds, ever. Removed `Refunded` from `payment_status` in both `orders`
   and `payment_transactions`. If a future phase needs it, add it back then
   — don't build toward it speculatively now.

6. **Rating rollup on both `products` and `product_variants`.** Kept both
   per instruction, structured so either can be dropped later without
   touching the other: each has its own `average_rating`/`review_count`
   columns and its own `UPDATE` block inside `recalc_review_rollups()`.
   Product-level numbers are a true aggregate across all of that product's
   variants' *approved* reviews — not a copy of one variant's numbers.

7. **Pricing display.** Owner-confirmed: `selling_price` / `mrp` on
   `product_variants` are pre-tax. The frontend must NOT present these as
   the final price — GST is added at checkout/invoice time. `orders.gst` is
   the total tax amount and must equal
   `invoices.cgst + invoices.sgst + invoices.igst` for that order — enforce
   this sum wherever invoices get generated, don't let the two drift apart.

8. **WhatsApp provider: Cloud API.** Client has a Meta Business account
   already, so `apps/api/src/services/notifications/whatsapp.service.ts` is
   built against the WhatsApp Cloud API, not CallMeBot. Needs
   `WHATSAPP_CLOUD_API_TOKEN` and `WHATSAPP_CLOUD_API_PHONE_ID` in `.env`.

9. **Auth role resolution: DB lookup, not JWT custom claims.** RLS policies
   and Express middleware resolve role/branch by joining `auth.uid()`
   against `public.users` on each request (see `auth_role_name()` /
   `auth_branch_id()` functions in the migration). Simpler to ship correctly
   than a custom access token hook. Revisit only if this join shows up as a
   real bottleneck — at ~200 products / 3 branches it won't.

10. **No separate `manager.routes.ts`.** Branch Manager–accessible operations
    live inside `inventory.routes.ts` (stock receive, adjustments, transfers)
    and `admin.routes.ts` (dashboard, review moderation) with
    `requireRole('Branch Manager', 'Owner')` on each route rather than in a
    dedicated `manager.routes.ts` file. Rationale: the permission model is
    "Owner can do everything; Manager can do most things, scoped to their
    branch" — two roles sharing routes with a per-handler role check is
    simpler and more grep-able than maintaining a third route file that would
    duplicate most of the same controller imports. Branch scoping is handled
    by the separate `requireOwnBranch()` middleware when needed. If a fourth
    role is ever added with genuinely different route shapes (not just
    different permissions on the same endpoints), revisit then.
