import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { ApiError } from '../middleware/error.middleware';

// ── GET /inventory ───────────────────────────────────────────────────
// Branch inventory list. Manager: scoped to their branch. Owner: all branches.
export async function listInventory(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const branchFilter = user.role === 'Branch Manager' ? user.branchId : (req.query.branchId as string | undefined);
    const search = req.query.search as string | undefined;
    const category = req.query.category as string | undefined;
    const brand = req.query.brand as string | undefined;
    const status = req.query.status as string | undefined;
    const page = Number(req.query.page) || 1;
    const limit = Math.min(Number(req.query.limit) || 50, 100);
    const offset = (page - 1) * limit;

    let query = supabaseAdmin
      .from('product_variants')
      .select(`
        id, sku, color, product_id,
        products!inner(id, product_name, model_number, category_id, brand_id),
        branch_inventory(id, branch_id, available_quantity, reserved_quantity, branches!branch_inventory_branch_id_fkey(branch_name))
      `, { count: 'exact' });

    if (search) {
      let matchingProductIds: string[] = [];
      const { data: matched, error: matchError } = await supabaseAdmin
        .from('products')
        .select('id')
        .ilike('product_name', `%${search}%`);

      if (matchError) {
        console.warn('[Inventory] Product search warning:', matchError);
      }
        
      if (matched && matched.length > 0) {
        matchingProductIds = matched.map((p: any) => p.id);
      }
      
      if (matchingProductIds.length > 0) {
        query = query.or(`sku.ilike.%${search}%,product_id.in.(${matchingProductIds.join(',')})`);
      } else {
        query = query.or(`sku.ilike.%${search}%`);
      }
    }

    if (category) query = query.eq('products.category_id', category);
    if (brand) query = query.eq('products.brand_id', brand);
    if (status === 'active') query = query.eq('is_active', true);
    if (status === 'inactive') query = query.eq('is_active', false);

    const { data, count, error } = await query.range(offset, offset + limit - 1);
    if (error) throw new ApiError(500, 'QUERY_ERROR', error.message);

    const items: any[] = [];
    
    data?.forEach((variant: any) => {
      const inventory = variant.branch_inventory || [];
      const productId = variant.product_id || variant.products?.id;

      if (branchFilter) {
        const bi = inventory.find((i: any) => i.branch_id === branchFilter);
        items.push({
          id: bi?.id || null, // null if no inventory record exists yet!
          variant_id: variant.id,
          product_id: productId,
          sku: variant.sku,
          color: variant.color,
          product_name: variant.products?.product_name,
          model_number: variant.products?.model_number,
          branch_id: branchFilter,
          branch_name: bi?.branches?.branch_name || 'N/A',
          available_quantity: bi ? bi.available_quantity : 0,
          reserved_quantity: bi ? bi.reserved_quantity : 0,
        });
      } else {
        if (inventory.length === 0) {
          items.push({
            id: null,
            variant_id: variant.id,
            product_id: productId,
            sku: variant.sku,
            color: variant.color,
            product_name: variant.products?.product_name,
            model_number: variant.products?.model_number,
            branch_id: null,
            branch_name: 'N/A',
            available_quantity: 0,
            reserved_quantity: 0,
          });
        } else {
          inventory.forEach((bi: any) => {
            items.push({
              id: bi.id,
              variant_id: variant.id,
              product_id: productId,
              sku: variant.sku,
              color: variant.color,
              product_name: variant.products?.product_name,
              model_number: variant.products?.model_number,
              branch_id: bi.branch_id,
              branch_name: bi.branches?.branch_name || 'N/A',
              available_quantity: bi.available_quantity,
              reserved_quantity: bi.reserved_quantity,
            });
          });
        }
      }
    });

    res.json({
      success: true,
      message: 'Inventory retrieved.',
      data: { items, total: count ?? 0, page, limit },
    });
  } catch (err) {
    next(err);
  }
}

// ── GET /inventory/:id ───────────────────────────────────────────────
export async function getInventoryItem(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const { data, error } = await supabaseAdmin
      .from('branch_inventory')
      .select(`
        *, branches!branch_inventory_branch_id_fkey(branch_name),
        product_variants(*, products(product_name, model_number))
      `)
      .eq('id', id)
      .single();

    if (error || !data) throw new ApiError(404, 'NOT_FOUND', 'Inventory item not found.');

    res.json({ success: true, message: 'Inventory item retrieved.', data });
  } catch (err) {
    next(err);
  }
}

// ── GET /inventory/:id/transactions ──────────────────────────────────
export async function getTransactions(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const page = Number(req.query.page) || 1;
    const limit = Math.min(Number(req.query.limit) || 30, 100);
    const offset = (page - 1) * limit;

    const { data, count, error } = await supabaseAdmin
      .from('inventory_transactions')
      .select('*, users!performed_by(full_name)', { count: 'exact' })
      .eq('branch_inventory_id', id)
      .order('created_at', { ascending: false })
      .range(offset, offset + limit - 1);

    if (error) throw new ApiError(500, 'QUERY_ERROR', error.message);

    const transactions = (data ?? []).map((row: Record<string, unknown>) => {
      const performer = row.users as Record<string, unknown>;
      return {
        ...row,
        performedByName: performer?.full_name ?? 'Unknown',
      };
    });

    res.json({
      success: true,
      message: 'Transactions retrieved.',
      data: { transactions, total: count ?? 0, page, limit },
    });
  } catch (err) {
    next(err);
  }
}

// ── POST /inventory/receive-stock ────────────────────────────────────
export async function receiveStock(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const { variantId, branchId, quantity, remarks } = req.body;

    // Branch Manager can only receive for their own branch
    if (user.role === 'Branch Manager' && user.branchId !== branchId) {
      throw new ApiError(403, 'FORBIDDEN', 'Not authorized for this branch.');
    }

    // Upsert branch_inventory row (create if doesn't exist)
    const { data: existing } = await supabaseAdmin
      .from('branch_inventory')
      .select('id')
      .eq('branch_id', branchId)
      .eq('variant_id', variantId)
      .maybeSingle();

    let branchInventoryId: string;

    if (existing) {
      branchInventoryId = existing.id;
    } else {
      const { data: created, error: createErr } = await supabaseAdmin
        .from('branch_inventory')
        .insert({ branch_id: branchId, variant_id: variantId, available_quantity: 0 })
        .select('id')
        .single();
      if (createErr || !created) {
        throw new ApiError(500, 'INSERT_ERROR', createErr?.message ?? 'Could not create inventory row.');
      }
      branchInventoryId = created.id;
    }

    // Insert transaction — the DB trigger will handle the quantity update
    const { data: txn, error: txnErr } = await supabaseAdmin
      .from('inventory_transactions')
      .insert({
        branch_inventory_id: branchInventoryId,
        transaction_type: 'STOCK_RECEIVED',
        quantity,
        performed_by: user.id,
        remarks: remarks ?? null,
      })
      .select()
      .single();

    if (txnErr) throw new ApiError(500, 'INSERT_ERROR', txnErr.message);

    res.status(201).json({
      success: true,
      message: `Received ${quantity} units.`,
      data: txn,
    });
  } catch (err) {
    next(err);
  }
}

// ── POST /inventory/adjustment ───────────────────────────────────────
export async function adjustInventory(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const { variantId, branchId, quantity, direction, reason } = req.body;

    if (user.role === 'Branch Manager' && user.branchId !== branchId) {
      throw new ApiError(403, 'FORBIDDEN', 'Not authorized for this branch.');
    }

    // Find branch_inventory row or create it
    const { data: existingBi } = await supabaseAdmin
      .from('branch_inventory')
      .select('id')
      .eq('branch_id', branchId)
      .eq('variant_id', variantId)
      .maybeSingle();

    let branchInventoryId: string;

    if (existingBi) {
      branchInventoryId = existingBi.id;
    } else {
      const { data: created, error: createErr } = await supabaseAdmin
        .from('branch_inventory')
        .insert({ branch_id: branchId, variant_id: variantId, available_quantity: 0 })
        .select('id')
        .single();
      if (createErr || !created) {
        throw new ApiError(500, 'INSERT_ERROR', createErr?.message ?? 'Could not create inventory row.');
      }
      branchInventoryId = created.id;
    }

    const transactionType = direction === 'increase' ? 'ADJUSTMENT_INCREASE' : 'ADJUSTMENT_DECREASE';

    const { data: txn, error: txnErr } = await supabaseAdmin
      .from('inventory_transactions')
      .insert({
        branch_inventory_id: branchInventoryId,
        transaction_type: transactionType,
        quantity,
        performed_by: user.id,
        remarks: reason,
      })
      .select()
      .single();

    if (txnErr) {
      // CHECK constraint violation = not enough stock
      if (txnErr.code === '23514') {
        throw new ApiError(422, 'INSUFFICIENT_STOCK', 'Adjustment would result in negative stock.');
      }
      throw new ApiError(500, 'INSERT_ERROR', txnErr.message);
    }

    res.status(201).json({
      success: true,
      message: `Stock ${direction}d by ${quantity} units.`,
      data: txn,
    });
  } catch (err) {
    next(err);
  }
}

// ── GET /inventory/transfers ─────────────────────────────────────────
export async function listTransfers(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const page = Number(req.query.page) || 1;
    const limit = Math.min(Number(req.query.limit) || 30, 100);
    const offset = (page - 1) * limit;

    let query = supabaseAdmin
      .from('stock_transfers')
      .select(`
        *,
        product_variants!variant_id(sku, color, products(product_name)),
        source:branches!source_branch_id(branch_name),
        destination:branches!destination_branch_id(branch_name),
        initiator:users!stock_transfers_initiated_by_fkey(full_name),
        receiver:users!stock_transfers_received_by_fkey(full_name)
      `, { count: 'exact' });

    // Branch Manager sees only transfers involving their branch
    if (user.role === 'Branch Manager') {
      query = query.or(`source_branch_id.eq.${user.branchId},destination_branch_id.eq.${user.branchId}`);
    }

    query = query.order('created_at', { ascending: false }).range(offset, offset + limit - 1);

    const { data, count, error } = await query;
    if (error) throw new ApiError(500, 'QUERY_ERROR', error.message);

    res.json({
      success: true,
      message: 'Transfers retrieved.',
      data: { transfers: data ?? [], total: count ?? 0, page, limit },
    });
  } catch (err) {
    next(err);
  }
}

// ── POST /inventory/transfers ────────────────────────────────────────
// Delegates all DB work to the initiate_stock_transfer() Postgres RPC so that
// the transfer record, TRANSFER_OUT transaction, and status update run inside
// one ACID transaction — no partial-execution possible.
export async function createTransfer(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const { variantId, sourceBranchId, destinationBranchId, quantity } = req.body;

    // Branch Manager can only initiate from their own branch (app-level guard).
    if (user.role === 'Branch Manager' && user.branchId !== sourceBranchId) {
      throw new ApiError(403, 'FORBIDDEN', 'You can only transfer stock from your own branch.');
    }

    const { data: transfer, error: rpcErr } = await supabaseAdmin.rpc(
      'initiate_stock_transfer',
      {
        p_variant_id:            variantId,
        p_source_branch_id:      sourceBranchId,
        p_destination_branch_id: destinationBranchId,
        p_quantity:              quantity,
        p_initiated_by:          user.id,
      },
    );

    if (rpcErr) {
      // Map Postgres exception names raised inside the RPC to HTTP errors.
      const msg = rpcErr.message ?? '';
      if (msg.includes('INSUFFICIENT_STOCK')) {
        throw new ApiError(422, 'INSUFFICIENT_STOCK', 'Not enough stock at the source branch.');
      }
      if (msg.includes('SOURCE_NO_INVENTORY')) {
        throw new ApiError(404, 'NOT_FOUND', 'Source branch has no inventory record for this variant.');
      }
      throw new ApiError(500, 'RPC_ERROR', rpcErr.message);
    }

    res.status(201).json({
      success: true,
      message: 'Transfer initiated.',
      data: transfer,
    });
  } catch (err) {
    next(err);
  }
}

// ── POST /inventory/transfers/:id/complete ───────────────────────────
// Delegates to complete_stock_transfer() RPC: destination upsert, TRANSFER_IN
// transaction, and status update all run atomically.  The SELECT … FOR UPDATE
// inside the RPC prevents double-completion races.
export async function completeTransfer(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const { id } = req.params;

    // Branch Manager scope guard: fetch the transfer first so we can check the
    // destination branch before calling the RPC (app-level authorisation).
    if (user.role === 'Branch Manager') {
      const { data: transfer } = await supabaseAdmin
        .from('stock_transfers')
        .select('destination_branch_id')
        .eq('id', id)
        .single();

      if (!transfer) throw new ApiError(404, 'NOT_FOUND', 'Transfer not found.');
      if (transfer.destination_branch_id !== user.branchId) {
        throw new ApiError(403, 'FORBIDDEN', 'You can only receive transfers at your own branch.');
      }
    }

    const { data: updated, error: rpcErr } = await supabaseAdmin.rpc(
      'complete_stock_transfer',
      {
        p_transfer_id: id,
        p_received_by: user.id,
      },
    );

    if (rpcErr) {
      const msg = rpcErr.message ?? '';
      if (msg.includes('TRANSFER_NOT_FOUND')) {
        throw new ApiError(404, 'NOT_FOUND', 'Transfer not found.');
      }
      if (msg.includes('ALREADY_COMPLETED')) {
        throw new ApiError(422, 'ALREADY_COMPLETED', 'Transfer already completed.');
      }
      if (msg.includes('TRANSFER_CANCELLED')) {
        throw new ApiError(422, 'CANCELLED', 'Transfer was cancelled.');
      }
      throw new ApiError(500, 'RPC_ERROR', rpcErr.message);
    }

    res.json({
      success: true,
      message: 'Transfer completed.',
      data: updated,
    });
  } catch (err) {
    next(err);
  }
}
