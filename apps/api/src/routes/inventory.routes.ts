import { Router } from 'express';
import { requireAuth, requireRole } from '../middleware/auth.middleware';
import { validateBody } from '../middleware/validate.middleware';
import { inventoryAdjustmentSchema, stockTransferSchema, stockReceiveSchema } from '@secondeye/validation';
import {
  listInventory,
  getInventoryItem,
  getTransactions,
  receiveStock,
  adjustInventory,
  listTransfers,
  createTransfer,
  completeTransfer,
} from '../controllers/inventory.controller';

const router = Router();
router.use(requireAuth, requireRole('Branch Manager', 'Owner'));

// ── Literal-path routes MUST come before /:id — Express matches top-to-bottom.
// A request to GET /transfers would be swallowed by /:id (id="transfers") if
// the wildcard is registered first.
router.get('/transfers', listTransfers);                                           // 12.4
router.post('/transfers', validateBody(stockTransferSchema), createTransfer);       // 12.5
router.post('/transfers/:id/complete', completeTransfer);                           // 12.6
router.post('/receive-stock', validateBody(stockReceiveSchema), receiveStock);      // 11.4
router.post('/adjustment', validateBody(inventoryAdjustmentSchema), adjustInventory); // INV-003

// ── Dynamic-segment routes last ─────────────────────────────────────────────
router.get('/', listInventory);                                                    // 12.1
router.get('/:id', getInventoryItem);                                              // 12.2
router.get('/:id/transactions', getTransactions);                                  // 12.3

export default router;
