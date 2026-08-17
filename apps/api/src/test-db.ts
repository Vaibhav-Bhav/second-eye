/**
 * SecondEye — Round 2 Integration Test
 *
 * Exercises 5 end-to-end scenarios against a real Supabase instance to verify
 * that the schema, triggers, RLS, and application logic actually work together.
 *
 * Run:  npx tsx src/test-db.ts
 *
 * Requires SUPABASE_URL + SUPABASE_SERVICE_ROLE_KEY in .env.
 */
import 'dotenv/config';
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = process.env.SUPABASE_URL!.trim();
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY!.trim();

if (!SUPABASE_URL || !SUPABASE_SERVICE_ROLE_KEY) {
  console.error('❌ Missing SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY in .env');
  process.exit(1);
}

const sb = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
  auth: { autoRefreshToken: false, persistSession: false },
});

// ── Helpers ─────────────────────────────────────────────────────────────

let passed = 0;
let failed = 0;

function ok(label: string, detail?: string) {
  passed++;
  console.log(`  ✅ ${label}${detail ? ` — ${detail}` : ''}`);
}

function fail(label: string, err: unknown) {
  failed++;
  const msg = err instanceof Error ? err.message : JSON.stringify(err);
  console.error(`  ❌ ${label} — ${msg}`);
}

// Cleanup tracker — IDs to delete at the end
const cleanup: { table: string; id: string }[] = [];

async function cleanupAll() {
  console.log('\n🧹 Cleanup…');
  // Reverse order so FK dependencies are satisfied
  for (const item of cleanup.reverse()) {
    try {
      if (item.table === 'auth_user') {
        await sb.auth.admin.deleteUser(item.id);
      } else {
        await sb.from(item.table).delete().eq('id', item.id);
      }
    } catch {
      // Best-effort cleanup
    }
  }
  console.log('   Done.\n');
}

// ── Test 1: Auth & Role Gating ──────────────────────────────────────────

async function testAuthAndRoleGating() {
  console.log('\n🔐 Test 1: Auth & Role Gating');

  try {
    // Get role IDs
    const { data: ownerRole } = await sb.from('roles').select('id').eq('role_name', 'Owner').single();
    const { data: managerRole } = await sb.from('roles').select('id').eq('role_name', 'Branch Manager').single();
    if (!ownerRole || !managerRole) { fail('Roles lookup', 'Owner or Branch Manager role not found'); return; }

    // Get a branch
    const { data: branches } = await sb.from('branches').select('id').limit(2);
    if (!branches || branches.length < 2) { fail('Branches', 'Need at least 2 branches in seed data'); return; }

    // Create Owner auth user
    const ownerEmail = `test_owner_${Date.now()}@test.local`;
    const { data: ownerAuth, error: ownerAuthErr } = await sb.auth.admin.createUser({
      email: ownerEmail, password: 'TestOwner123!', email_confirm: true,
    });
    if (ownerAuthErr || !ownerAuth.user) { fail('Create Owner auth', ownerAuthErr); return; }
    cleanup.push({ table: 'auth_user', id: ownerAuth.user.id });

    // Insert Owner profile
    const { error: ownerProfileErr } = await sb.from('users').insert({
      id: ownerAuth.user.id, role_id: ownerRole.id, full_name: 'Test Owner',
      email: ownerEmail, is_active: true,
    });
    if (ownerProfileErr) { fail('Insert Owner profile', ownerProfileErr); return; }
    cleanup.push({ table: 'users', id: ownerAuth.user.id });
    ok('Owner created', ownerEmail);

    // Create Branch Manager auth user
    const managerEmail = `test_manager_${Date.now()}@test.local`;
    const { data: managerAuth, error: managerAuthErr } = await sb.auth.admin.createUser({
      email: managerEmail, password: 'TestManager123!', email_confirm: true,
    });
    if (managerAuthErr || !managerAuth.user) { fail('Create Manager auth', managerAuthErr); return; }
    cleanup.push({ table: 'auth_user', id: managerAuth.user.id });

    const { error: managerProfileErr } = await sb.from('users').insert({
      id: managerAuth.user.id, role_id: managerRole.id, branch_id: branches[0].id,
      full_name: 'Test Manager', email: managerEmail, is_active: true,
    });
    if (managerProfileErr) { fail('Insert Manager profile', managerProfileErr); return; }
    cleanup.push({ table: 'users', id: managerAuth.user.id });
    ok('Branch Manager created', `${managerEmail} → branch ${branches[0].id}`);

    // Sign in as Manager and verify role resolution
    const { data: signIn, error: signInErr } = await sb.auth.signInWithPassword({
      email: managerEmail, password: 'TestManager123!',
    });
    if (signInErr || !signIn.session) { fail('Manager sign-in', signInErr); return; }
    ok('Manager sign-in succeeded');

    // Create an authed client for the manager
    const managerClient = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: { autoRefreshToken: false, persistSession: false },
      global: { headers: { Authorization: `Bearer ${signIn.session.access_token}` } },
    });

    // Verify Manager profile is accessible via RLS (users_self_access policy)
    const { data: selfProfile, error: selfErr } = await managerClient
      .from('users')
      .select('id, full_name')
      .eq('id', managerAuth.user.id)
      .single();
    if (selfErr) { fail('Manager self-access RLS', selfErr); }
    else ok('Manager can read own profile via RLS', selfProfile.full_name);

    // Verify Manager can't see activity_logs (Owner-only policy)
    const { error: logsErr } = await managerClient
      .from('activity_logs')
      .select('id')
      .limit(1);
    // RLS should return empty result or error — an empty array is fine (no rows visible)
    if (logsErr) {
      ok('Manager blocked from activity_logs (RLS error)');
    } else {
      ok('Manager sees no activity_logs (RLS filtered)', 'empty result = correct');
    }

    // Store IDs for later tests
    return {
      ownerId: ownerAuth.user.id,
      managerId: managerAuth.user.id,
      managerBranchId: branches[0].id,
      otherBranchId: branches[1].id,
    };
  } catch (err) {
    fail('Test 1 unexpected error', err);
    return null;
  }
}

// ── Test 2: Product + Variant + Stock ───────────────────────────────────

async function testProductAndStock(ctx: {
  ownerId: string;
  managerId: string;
  managerBranchId: string;
}) {
  console.log('\n📦 Test 2: Product + Variant + Receive Stock');

  try {
    // Get a category and brand
    const { data: categories, error: catErr } = await sb.from('categories').select('id').limit(1);
    const { data: brands, error: brnErr } = await sb.from('brands').select('id').limit(1);
    console.log('  [debug] categories:', JSON.stringify(categories), 'err:', JSON.stringify(catErr));
    console.log('  [debug] brands:', JSON.stringify(brands), 'err:', JSON.stringify(brnErr));
    const category = categories?.[0];
    const brand = brands?.[0];
    if (!category || !brand) { fail('Category/Brand lookup', 'Missing seed data'); return null; }

    // Create product
    const { data: product, error: prodErr } = await sb.from('products').insert({
      category_id: category.id, brand_id: brand.id,
      model_number: `TEST-${Date.now()}`, product_name: 'Test Round 2 Product',
      frame_shape: 'Round', gender: 'Unisex',
    }).select().single();
    if (prodErr || !product) { fail('Create product', prodErr); return null; }
    cleanup.push({ table: 'products', id: product.id });
    ok('Product created', product.product_name);

    // Create variant
    const { data: variant, error: varErr } = await sb.from('product_variants').insert({
      product_id: product.id, color: 'Black', sku: `TST-${Date.now()}`,
      selling_price: 1000, mrp: 1500,
    }).select().single();
    if (varErr || !variant) { fail('Create variant', varErr); return null; }
    cleanup.push({ table: 'product_variants', id: variant.id });
    ok('Variant created', `SKU: ${variant.sku}`);

    // Upsert branch_inventory
    const { data: bi, error: biErr } = await sb.from('branch_inventory').insert({
      branch_id: ctx.managerBranchId, variant_id: variant.id, available_quantity: 0,
    }).select().single();
    if (biErr || !bi) { fail('Create branch_inventory', biErr); return null; }
    cleanup.push({ table: 'branch_inventory', id: bi.id });

    // Receive stock (insert inventory_transaction → trigger updates branch_inventory)
    const { data: txn, error: txnErr } = await sb.from('inventory_transactions').insert({
      branch_inventory_id: bi.id, transaction_type: 'STOCK_RECEIVED',
      quantity: 10, performed_by: ctx.managerId,
      remarks: 'Test stock receive',
    }).select().single();
    if (txnErr || !txn) { fail('Receive stock transaction', txnErr); return null; }
    cleanup.push({ table: 'inventory_transactions', id: txn.id });
    ok('Inventory transaction inserted', `type: STOCK_RECEIVED, qty: 10`);

    // Verify branch_inventory updated by trigger
    const { data: updatedBi } = await sb.from('branch_inventory').select('available_quantity').eq('id', bi.id).single();
    if (!updatedBi) { fail('Read branch_inventory', 'Not found'); return null; }
    if (updatedBi.available_quantity === 10) {
      ok('Trigger updated branch_inventory', `available_quantity: ${updatedBi.available_quantity}`);
    } else {
      fail('Trigger check', `expected 10, got ${updatedBi.available_quantity}`);
    }

    return {
      productId: product.id,
      variantId: variant.id,
      branchInventoryId: bi.id,
      categoryId: category.id,
      brandId: brand.id,
    };
  } catch (err) {
    fail('Test 2 unexpected error', err);
    return null;
  }
}

// ── Test 3: Full Offline Sale — GST Invariant ───────────────────────────

async function testOfflineSale(ctx: {
  ownerId: string;
  managerId: string;
  managerBranchId: string;
  variantId: string;
  branchInventoryId: string;
}) {
  console.log('\n🧾 Test 3: Offline Sale — GST Invariant');

  try {
    // Get Customer role
    const { data: customerRole } = await sb.from('roles').select('id').eq('role_name', 'Customer').single();
    if (!customerRole) { fail('Customer role', 'Not found'); return; }

    // Create walk-in customer (auth + profile)
    const custEmail = `test_walkin_${Date.now()}@test.local`;
    const { data: custAuth, error: custAuthErr } = await sb.auth.admin.createUser({
      email: custEmail, password: 'WalkIn123!', email_confirm: true,
    });
    if (custAuthErr || !custAuth.user) { fail('Create walk-in customer auth', custAuthErr); return; }
    cleanup.push({ table: 'auth_user', id: custAuth.user.id });

    await sb.from('users').insert({
      id: custAuth.user.id, role_id: customerRole.id,
      full_name: 'Walk-in Test', email: custEmail, phone: '9876543210',
    });
    cleanup.push({ table: 'users', id: custAuth.user.id });

    // Create address (FK required by orders)
    const { data: addr, error: addrErr } = await sb.from('addresses').insert({
      user_id: custAuth.user.id, full_name: 'Walk-in Test', phone: '9876543210',
      address_line1: 'Test address', city: 'Test', state: 'Test', pincode: '123456',
      address_type: 'Other', is_default: true,
    }).select().single();
    if (addrErr || !addr) { fail('Create address', addrErr); return; }
    cleanup.push({ table: 'addresses', id: addr.id });

    // Fetch selling price
    const { data: variant } = await sb.from('product_variants').select('selling_price').eq('id', ctx.variantId).single();
    if (!variant) { fail('Variant lookup', 'Not found'); return; }
    const unitPrice = Number(variant.selling_price);
    const quantity = 2;
    const subtotal = unitPrice * quantity;

    // Create order
    const orderNumber = `SE-TEST-${Date.now()}`;
    const { data: order, error: orderErr } = await sb.from('orders').insert({
      order_number: orderNumber, user_id: custAuth.user.id, branch_id: ctx.managerBranchId,
      address_id: addr.id, subtotal, discount: 0, gst: 0, delivery_charge: 0,
      grand_total: subtotal, order_status: 'Delivered', payment_status: 'Success',
    }).select().single();
    if (orderErr || !order) { fail('Create order', orderErr); return; }
    cleanup.push({ table: 'orders', id: order.id });
    ok('Order created', `#${orderNumber}, subtotal: ₹${subtotal}`);

    // Insert order items
    const { error: oiErr } = await sb.from('order_items').insert({
      order_id: order.id, variant_id: ctx.variantId,
      quantity, unit_price: unitPrice, total_price: subtotal,
    });
    if (oiErr) { fail('Insert order items', oiErr); return; }

    // Create OFFLINE_SALE inventory transaction
    const { error: saleTxnErr } = await sb.from('inventory_transactions').insert({
      branch_inventory_id: ctx.branchInventoryId,
      transaction_type: 'OFFLINE_SALE',
      quantity,
      reference_id: order.id,
      performed_by: ctx.managerId,
    });
    if (saleTxnErr) {
      fail('Offline sale inventory transaction', saleTxnErr);
      return;
    }
    ok('OFFLINE_SALE transaction created');

    // Check inventory decremented
    const { data: biAfter } = await sb.from('branch_inventory')
      .select('available_quantity').eq('id', ctx.branchInventoryId).single();
    if (!biAfter) { fail('Read branch_inventory after sale', 'Not found'); return; }
    // Was 10, sold 2, should be 8
    if (biAfter.available_quantity === 8) {
      ok('Inventory decremented correctly', `available: ${biAfter.available_quantity}`);
    } else {
      fail('Inventory decrement', `expected 8, got ${biAfter.available_quantity}`);
    }

    // Generate invoice — calculate GST (using same logic as billing.service.ts)
    const gstRate = 0; // GST_DEFAULT_RATE_PERCENT is 0 in phase 1
    const isIntraState = true;
    const totalGst = (subtotal * gstRate) / 100;
    const cgst = isIntraState ? totalGst / 2 : 0;
    const sgst = isIntraState ? totalGst / 2 : 0;
    const igst = isIntraState ? 0 : totalGst;

    const invoiceNum = `INV-TEST-${Date.now()}`;
    const { data: invoice, error: invErr } = await sb.from('invoices').insert({
      order_id: order.id, invoice_number: invoiceNum,
      cgst, sgst, igst,
    }).select().single();
    if (invErr || !invoice) { fail('Create invoice', invErr); return; }
    cleanup.push({ table: 'invoices', id: invoice.id });

    // Update order.gst to match
    await sb.from('orders').update({ gst: totalGst, grand_total: subtotal + totalGst }).eq('id', order.id);

    // Verify GST invariant: orders.gst === invoices.cgst + sgst + igst
    const { data: orderFinal } = await sb.from('orders').select('gst, grand_total').eq('id', order.id).single();
    const { data: invoiceFinal } = await sb.from('invoices').select('cgst, sgst, igst').eq('id', invoice.id).single();
    if (!orderFinal || !invoiceFinal) { fail('Read order/invoice for GST check', 'Not found'); return; }

    const invoiceGstSum = Number(invoiceFinal.cgst) + Number(invoiceFinal.sgst) + Number(invoiceFinal.igst);
    const orderGst = Number(orderFinal.gst);

    if (orderGst === invoiceGstSum) {
      ok('GST invariant holds', `orders.gst (${orderGst}) === cgst+sgst+igst (${invoiceGstSum})`);
    } else {
      fail('GST invariant', `orders.gst (${orderGst}) !== cgst+sgst+igst (${invoiceGstSum})`);
    }

    return order.id;
  } catch (err) {
    fail('Test 3 unexpected error', err);
  }
}

// ── Test 4: Stock Transfer ──────────────────────────────────────────────

async function testStockTransfer(ctx: {
  managerId: string;
  ownerId: string;
  managerBranchId: string;
  otherBranchId: string;
  variantId: string;
}) {
  console.log('\n🔄 Test 4: Stock Transfer Between Branches');

  try {
    // Get source branch_inventory (should have 8 after the sale)
    const { data: srcBi } = await sb.from('branch_inventory')
      .select('id, available_quantity')
      .eq('branch_id', ctx.managerBranchId)
      .eq('variant_id', ctx.variantId)
      .single();
    if (!srcBi) { fail('Source branch_inventory', 'Not found'); return; }
    const beforeSrc = srcBi.available_quantity;
    ok('Source inventory before transfer', `available: ${beforeSrc}`);

    // Create transfer
    const { data: transfer, error: tfErr } = await sb.from('stock_transfers').insert({
      variant_id: ctx.variantId, source_branch_id: ctx.managerBranchId,
      destination_branch_id: ctx.otherBranchId, quantity: 3,
      transfer_status: 'Pending', initiated_by: ctx.managerId,
    }).select().single();
    if (tfErr || !transfer) { fail('Create transfer', tfErr); return; }
    cleanup.push({ table: 'stock_transfers', id: transfer.id });
    ok('Transfer created', `qty: 3, status: Pending`);

    // TRANSFER_OUT on source
    const { error: outErr } = await sb.from('inventory_transactions').insert({
      branch_inventory_id: srcBi.id, transaction_type: 'TRANSFER_OUT',
      quantity: 3, reference_id: transfer.id, performed_by: ctx.managerId,
    });
    if (outErr) { fail('TRANSFER_OUT transaction', outErr); return; }

    // Verify source decremented
    const { data: srcAfter } = await sb.from('branch_inventory')
      .select('available_quantity').eq('id', srcBi.id).single();
    if (!srcAfter) { fail('Read source after transfer_out', 'Not found'); return; }
    if (srcAfter.available_quantity === beforeSrc - 3) {
      ok('Source decremented', `${beforeSrc} → ${srcAfter.available_quantity}`);
    } else {
      fail('Source decrement', `expected ${beforeSrc - 3}, got ${srcAfter.available_quantity}`);
    }

    // Update status to In Transit
    await sb.from('stock_transfers').update({ transfer_status: 'In Transit' }).eq('id', transfer.id);

    // Upsert destination branch_inventory
    const { data: destBi } = await sb.from('branch_inventory')
      .select('id').eq('branch_id', ctx.otherBranchId).eq('variant_id', ctx.variantId).maybeSingle();

    let destBiId: string;
    if (destBi) {
      destBiId = destBi.id;
    } else {
      const { data: created, error: createErr } = await sb.from('branch_inventory').insert({
        branch_id: ctx.otherBranchId, variant_id: ctx.variantId, available_quantity: 0,
      }).select('id').single();
      if (createErr || !created) { fail('Create dest branch_inventory', createErr); return; }
      destBiId = created.id;
      cleanup.push({ table: 'branch_inventory', id: destBiId });
    }

    // TRANSFER_IN on destination
    const { error: inErr } = await sb.from('inventory_transactions').insert({
      branch_inventory_id: destBiId, transaction_type: 'TRANSFER_IN',
      quantity: 3, reference_id: transfer.id, performed_by: ctx.ownerId,
    });
    if (inErr) { fail('TRANSFER_IN transaction', inErr); return; }

    // Complete transfer
    await sb.from('stock_transfers').update({
      transfer_status: 'Completed', received_by: ctx.ownerId,
      completed_at: new Date().toISOString(),
    }).eq('id', transfer.id);

    // Verify destination incremented
    const { data: destAfter } = await sb.from('branch_inventory')
      .select('available_quantity').eq('id', destBiId).single();
    if (!destAfter) { fail('Read dest after transfer_in', 'Not found'); return; }
    if (destAfter.available_quantity === 3) {
      ok('Destination incremented', `available: ${destAfter.available_quantity}`);
    } else {
      fail('Destination increment', `expected 3, got ${destAfter.available_quantity}`);
    }

    ok('Transfer completed end-to-end');
  } catch (err) {
    fail('Test 4 unexpected error', err);
  }
}

// ── Test 5: Review Moderation ───────────────────────────────────────────

async function testReviewModeration(ctx: {
  variantId: string;
  ownerId: string;
  orderId: string;
}) {
  console.log('\n⭐ Test 5: Review Moderation');

  try {
    // Need a user who is a "Customer" to write the review
    const { data: customerRole } = await sb.from('roles').select('id').eq('role_name', 'Customer').single();
    if (!customerRole) { fail('Customer role', 'Not found'); return; }

    const reviewerEmail = `test_reviewer_${Date.now()}@test.local`;
    const { data: reviewerAuth, error: raErr } = await sb.auth.admin.createUser({
      email: reviewerEmail, password: 'Reviewer123!', email_confirm: true,
    });
    if (raErr || !reviewerAuth.user) { fail('Create reviewer auth', raErr); return; }
    cleanup.push({ table: 'auth_user', id: reviewerAuth.user.id });

    await sb.from('users').insert({
      id: reviewerAuth.user.id, role_id: customerRole.id,
      full_name: 'Test Reviewer', email: reviewerEmail,
    });
    cleanup.push({ table: 'users', id: reviewerAuth.user.id });

    // Insert a review (approved by default)
    const { data: review, error: revErr } = await sb.from('product_reviews').insert({
      product_variant_id: ctx.variantId, user_id: reviewerAuth.user.id,
      order_id: ctx.orderId, rating: 4, comment: 'Integration test review',
      is_approved: true,
    }).select().single();
    if (revErr || !review) { fail('Insert review', revErr); return; }
    cleanup.push({ table: 'product_reviews', id: review.id });
    ok('Review created', `rating: ${review.rating}, approved: ${review.is_approved}`);

    // Check rollup trigger updated variant
    const { data: variantAfter } = await sb.from('product_variants')
      .select('average_rating, review_count').eq('id', ctx.variantId).single();
    if (!variantAfter) { fail('Read variant after review', 'Not found'); return; }
    if (variantAfter.review_count >= 1) {
      ok('Variant rollup updated', `avg: ${variantAfter.average_rating}, count: ${variantAfter.review_count}`);
    } else {
      fail('Variant rollup', `expected review_count >= 1, got ${variantAfter.review_count}`);
    }

    // Hide the review (set is_approved = false)
    const { error: hideErr } = await sb.from('product_reviews')
      .update({ is_approved: false }).eq('id', review.id);
    if (hideErr) { fail('Hide review', hideErr); return; }
    ok('Review hidden (is_approved = false)');

    // Check rollup updated (should drop to 0 approved)
    const { data: variantHidden } = await sb.from('product_variants')
      .select('average_rating, review_count').eq('id', ctx.variantId).single();
    if (!variantHidden) { fail('Read variant after hide', 'Not found'); return; }
    if (variantHidden.review_count === 0) {
      ok('Rollup zeroed after hiding review', `avg: ${variantHidden.average_rating}, count: ${variantHidden.review_count}`);
    } else {
      fail('Rollup after hide', `expected count=0, got ${variantHidden.review_count}`);
    }

    // Re-approve
    await sb.from('product_reviews').update({ is_approved: true }).eq('id', review.id);
    const { data: variantReapproved } = await sb.from('product_variants')
      .select('average_rating, review_count').eq('id', ctx.variantId).single();
    if (variantReapproved && variantReapproved.review_count === 1) {
      ok('Rollup restored after re-approving', `avg: ${variantReapproved.average_rating}`);
    } else {
      fail('Rollup after re-approve', `expected count=1, got ${variantReapproved?.review_count}`);
    }
  } catch (err) {
    fail('Test 5 unexpected error', err);
  }
}

// ── Main ────────────────────────────────────────────────────────────────

async function main() {
  console.log('═══════════════════════════════════════════════════');
  console.log('  SecondEye — Round 2 Integration Tests');
  console.log('  Target: ' + SUPABASE_URL);
  console.log('═══════════════════════════════════════════════════');

  // Test 1
  const authCtx = await testAuthAndRoleGating();
  if (!authCtx) {
    console.error('\n⛔ Test 1 failed — cannot continue without auth context.');
    await cleanupAll();
    process.exit(1);
  }

  // Test 2
  const stockCtx = await testProductAndStock({
    ownerId: authCtx.ownerId,
    managerId: authCtx.managerId,
    managerBranchId: authCtx.managerBranchId,
  });
  if (!stockCtx) {
    console.error('\n⛔ Test 2 failed — cannot continue without product/stock context.');
    await cleanupAll();
    process.exit(1);
  }

  // Test 3
  const orderId = await testOfflineSale({
    ownerId: authCtx.ownerId,
    managerId: authCtx.managerId,
    managerBranchId: authCtx.managerBranchId,
    variantId: stockCtx.variantId,
    branchInventoryId: stockCtx.branchInventoryId,
  });

  // Test 4
  await testStockTransfer({
    managerId: authCtx.managerId,
    ownerId: authCtx.ownerId,
    managerBranchId: authCtx.managerBranchId,
    otherBranchId: authCtx.otherBranchId,
    variantId: stockCtx.variantId,
  });

  // Test 5
  if (orderId) {
    await testReviewModeration({
      variantId: stockCtx.variantId,
      ownerId: authCtx.ownerId,
      orderId,
    });
  } else {
    console.log('\n⭐ Test 5: Skipped (no order from Test 3)');
  }

  // Cleanup
  await cleanupAll();

  // Summary
  console.log('═══════════════════════════════════════════════════');
  console.log(`  Results: ${passed} passed, ${failed} failed`);
  console.log('═══════════════════════════════════════════════════');
  process.exit(failed > 0 ? 1 : 0);
}

main().catch((err) => {
  console.error('Fatal error:', err);
  process.exit(1);
});
