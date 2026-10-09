import { Router } from 'express';
import { requireAuth } from '../middleware/auth.middleware';
import { getWishlist, addToWishlist, removeFromWishlist } from '../controllers/wishlist.controller';

const router = Router();
router.use(requireAuth);

router.get('/', getWishlist);
router.post('/', addToWishlist);
router.delete('/variant/:variantId', removeFromWishlist);
router.delete('/:id', removeFromWishlist);

export default router;
