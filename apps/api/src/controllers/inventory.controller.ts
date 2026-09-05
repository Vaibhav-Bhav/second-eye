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
        id, sku, color,
        products!inner(product_name, model_number, category_id, brand_id),
        branch_inventory(id, branch_id, available_quantity, reserved_quantity, branches(branch_name))
      `, { count: 'exact' });

    if (search) {
      let matchingProductIds: string[] = [];
      const { data: matched } = await supabaseAdmin
        .from('products')
        .select('id')
        .ilike('product_name', `%${search}%`);
        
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
      if (branchFilter) {
        const bi = inventory.find((i: any) => i.branch_id === branchFilter);
        items.push({
          id: bi?.id || null, // null if no inventory record exists yet!
          variant_id: variant.id,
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
        *, branches(branch_name),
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
        initiator:users!initiated_by(full_name),
        receiver:users!received_by(full_name)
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
export async function createTransfer(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const { variantId, sourceBranchId, destinationBranchId, quantity } = req.body;

    // Branch Manager can only initiate from their branch
    if (user.role === 'Branch Manager' && user.branchId !== sourceBranchId) {
      throw new ApiError(403, 'FORBIDDEN', 'You can only transfer stock from your own branch.');
    }

    // Create transfer record
    const { data: transfer, error: transferErr } = await supabaseAdmin
      .from('stock_transfers')
      .insert({
        variant_id: variantId,
        source_branch_id: sourceBranchId,
        destination_branch_id: destinationBranchId,
        quantity,
        transfer_status: 'Pending',
        initiated_by: user.id,
      })
      .select()
      .single();

    if (transferErr) throw new ApiError(500, 'INSERT_ERROR', transferErr.message);

    // Create TRANSFER_OUT inventory transaction on source branch
    const { data: sourceBi } = await supabaseAdmin
      .from('branch_inventory')
      .select('id')
      .eq('branch_id', sourceBranchId)
      .eq('variant_id', variantId)
      .single();

    if (!sourceBi) throw new ApiError(404, 'NOT_FOUND', 'Source branch has no inventory for this variant.');

    const { error: txnErr } = await supabaseAdmin
      .from('inventory_transactions')
      .insert({
        branch_inventory_id: sourceBi.id,
        transaction_type: 'TRANSFER_OUT',
        quantity,
        reference_id: transfer.id,
        performed_by: user.id,
        remarks: `Transfer to ${destinationBranchId}`,
      });

    if (txnErr) {
      if (txnErr.code === '23514') {
        // Roll back the transfer
        await supabaseAdmin.from('stock_transfers').delete().eq('id', transfer.id);
        throw new ApiError(422, 'INSUFFICIENT_STOCK', 'Not enough stock to transfer.');
      }
      throw new ApiError(500, 'INSERT_ERROR', txnErr.message);
    }

    // Update transfer to In Transit
    await supabaseAdmin
      .from('stock_transfers')
      .update({ transfer_status: 'In Transit' })
      .eq('id', transfer.id);

    res.status(201).json({
      success: true,
      message: 'Transfer initiated.',
      data: { ...transfer, transfer_status: 'In Transit' },
    });
  } catch (err) {
    next(err);
  }
}

// ── POST /inventory/transfers/:id/complete ───────────────────────────
export async function completeTransfer(req: Request, res: Response, next: NextFunction) {
  try {
    const user = req.user!;
    const { id } = req.params;

    // Fetch transfer
    const { data: transfer } = await supabaseAdmin
      .from('stock_transfers')
      .select('*')
      .eq('id', id)
      .single();

    if (!transfer) throw new ApiError(404, 'NOT_FOUND', 'Transfer not found.');
    if (transfer.transfer_status === 'Completed') {
      throw new ApiError(422, 'ALREADY_COMPLETED', 'Transfer already completed.');
    }
    if (transfer.transfer_status === 'Cancelled') {
      throw new ApiError(422, 'CANCELLED', 'Transfer was cancelled.');
    }

    // Branch Manager can only complete transfers to their branch
    if (user.role === 'Branch Manager' && user.branchId !== transfer.destination_branch_id) {
      throw new ApiError(403, 'FORBIDDEN', 'You can only receive transfers at your own branch.');
    }

    // Upsert destination branch_inventory
    const { data: destBi } = await supabaseAdmin
      .from('branch_inventory')
      .select('id')
      .eq('branch_id', transfer.destination_branch_id)
      .eq('variant_id', transfer.variant_id)
      .maybeSingle();

    let destBiId: string;
    if (destBi) {
      destBiId = destBi.id;
    } else {
      const { data: created, error: createErr } = await supabaseAdmin
        .from('branch_inventory')
        .insert({
          branch_id: transfer.destination_branch_id,
          variant_id: transfer.variant_id,
          available_quantity: 0,
        })
        .select('id')
        .single();
      if (createErr || !created) {
        throw new ApiError(500, 'INSERT_ERROR', createErr?.message ?? 'Failed to create inventory row.');
      }
      destBiId = created.id;
    }

    // Insert TRANSFER_IN transaction
    const { error: txnErr } = await supabaseAdmin
      .from('inventory_transactions')
      .insert({
        branch_inventory_id: destBiId,
        transaction_type: 'TRANSFER_IN',
        quantity: transfer.quantity,
        reference_id: transfer.id,
        performed_by: user.id,
        remarks: `Transfer from ${transfer.source_branch_id}`,
      });

    if (txnErr) throw new ApiError(500, 'INSERT_ERROR', txnErr.message);

    // Mark transfer complete
    const { data: updated, error: updateErr } = await supabaseAdmin
      .from('stock_transfers')
      .update({
        transfer_status: 'Completed',
        received_by: user.id,
        completed_at: new Date().toISOString(),
      })
      .eq('id', id)
      .select()
      .single();

    if (updateErr) throw new ApiError(500, 'UPDATE_ERROR', updateErr.message);

    res.json({
      success: true,
      message: 'Transfer completed.',
      data: updated,
    });
  } catch (err) {
    next(err);
  }
}
