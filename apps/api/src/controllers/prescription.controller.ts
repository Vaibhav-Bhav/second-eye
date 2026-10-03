import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { ApiError } from '../middleware/error.middleware';

// GET /api/v1/prescriptions - Returns all prescriptions for req.user.id sorted by created_at DESC
export async function getPrescriptions(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.id;
    if (!userId) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Not authenticated.');
    }

    const { data, error } = await supabaseAdmin
      .from('prescriptions')
      .select('*')
      .eq('user_id', userId)
      .order('created_at', { ascending: false });

    if (error) {
      console.error('[PrescriptionController] Failed to fetch prescriptions:', error);
      throw new ApiError(500, 'DB_ERROR', error.message);
    }

    const prescriptions = (data || []).map((d: any) => ({
      id: d.id,
      type: d.prescription_type,
      prescription_type: d.prescription_type,
      details: d.details,
      imageUrl: d.image_url,
      image_url: d.image_url,
      name: d.name,
      createdAt: d.created_at,
      created_at: d.created_at,
    }));

    res.status(200).json({
      success: true,
      message: 'Prescriptions fetched successfully.',
      data: prescriptions,
    });
  } catch (err) {
    next(err);
  }
}

// POST /api/v1/prescriptions - Saves a new prescription (manual power chart or uploaded file URL)
export async function createPrescription(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.id;
    if (!userId) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Not authenticated.');
    }

    const { type, prescription_type, details, imageUrl, image_url, name } = req.body;
    const finalType = type || prescription_type || (imageUrl || image_url ? 'upload' : 'manual');
    const finalImage = imageUrl || image_url || null;

    // Duplicate Prevention
    const { data: existing } = await supabaseAdmin
      .from('prescriptions')
      .select('*')
      .eq('user_id', userId)
      .eq('prescription_type', finalType);

    if (existing && existing.length > 0) {
      if (finalType === 'manual' && details) {
        const isDuplicate = existing.find(p => JSON.stringify(p.details) === JSON.stringify(details));
        if (isDuplicate) {
          return res.status(200).json({
            success: true,
            message: 'Prescription already exists.',
            data: {
              id: isDuplicate.id,
              type: isDuplicate.prescription_type,
              prescription_type: isDuplicate.prescription_type,
              details: isDuplicate.details,
              imageUrl: isDuplicate.image_url,
              image_url: isDuplicate.image_url,
              name: isDuplicate.name,
              createdAt: isDuplicate.created_at,
              created_at: isDuplicate.created_at,
            },
          });
        }
      } else if (finalType === 'upload' && finalImage) {
        const isDuplicate = existing.find(p => p.image_url === finalImage);
        if (isDuplicate) {
          return res.status(200).json({
            success: true,
            message: 'Prescription already exists.',
            data: {
              id: isDuplicate.id,
              type: isDuplicate.prescription_type,
              prescription_type: isDuplicate.prescription_type,
              details: isDuplicate.details,
              imageUrl: isDuplicate.image_url,
              image_url: isDuplicate.image_url,
              name: isDuplicate.name,
              createdAt: isDuplicate.created_at,
              created_at: isDuplicate.created_at,
            },
          });
        }
      }
    }

    const finalName = name?.trim() || `Prescription - ${new Date().toLocaleDateString()}`;

    const { data: newPrescription, error: dbError } = await supabaseAdmin
      .from('prescriptions')
      .insert({
        user_id: req.user!.id,
        name: finalName,
        prescription_type: finalType,
        details: details || null,
        image_url: finalImage,
      })
      .select()
      .single();

    if (dbError) {
      console.error('[PrescriptionController] Insert Error:', dbError);
      throw new ApiError(500, 'DB_ERROR', dbError.message);
    }

    res.status(201).json({
      success: true,
      message: 'Prescription saved successfully.',
      data: {
        id: newPrescription.id,
        type: newPrescription.prescription_type,
        prescription_type: newPrescription.prescription_type,
        details: newPrescription.details,
        imageUrl: newPrescription.image_url,
        image_url: newPrescription.image_url,
        name: newPrescription.name,
        createdAt: newPrescription.created_at,
        created_at: newPrescription.created_at,
      },
    });
  } catch (err) {
    next(err);
  }
}

// DELETE /api/v1/prescriptions/:id - Deletes a prescription owned by req.user.id
export async function deletePrescription(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.id;
    if (!userId) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Not authenticated.');
    }

    const { id } = req.params;
    if (!id) {
      throw new ApiError(400, 'BAD_REQUEST', 'Prescription ID is required.');
    }

    // 1. Fetch prescription to check ownership and image URL for storage cleanup
    const { data: rx, error: fetchError } = await supabaseAdmin
      .from('prescriptions')
      .select('*')
      .eq('id', id)
      .eq('user_id', userId)
      .single();

    if (fetchError || !rx) {
      throw new ApiError(404, 'NOT_FOUND', 'Prescription not found or unauthorized.');
    }

    // 2. Clean up storage if it was an uploaded image
    if (rx.image_url && rx.prescription_type === 'upload') {
      try {
        const filePath = rx.image_url.split('/prescriptions/').pop();
        if (filePath) {
          await supabaseAdmin.storage.from('prescriptions').remove([filePath]);
        }
      } catch (storageErr) {
        console.warn('[PrescriptionController] Could not remove file from storage:', storageErr);
      }
    }

    // 3. Delete database record
    const { error: deleteError } = await supabaseAdmin
      .from('prescriptions')
      .delete()
      .eq('id', id)
      .eq('user_id', userId);

    if (deleteError) {
      console.error('[PrescriptionController] Delete Error:', deleteError);
      throw new ApiError(500, 'DB_ERROR', deleteError.message);
    }

    res.status(200).json({
      success: true,
      message: 'Prescription deleted successfully.',
      data: {},
    });
  } catch (err) {
    next(err);
  }
}
