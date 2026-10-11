import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { ApiError } from '../middleware/error.middleware';
import { StorageService } from '../services/storage.service';
import multer from 'multer';

// Use memory storage for processing uploads before sending to Cloudflare R2
const upload = multer({ storage: multer.memoryStorage() });

export const uploadPrescription = [
  upload.single('prescriptionImage'),
  async (req: Request, res: Response, next: NextFunction) => {
    try {
      const userId = req.user?.id;
      if (!userId) {
        throw new ApiError(401, 'UNAUTHORIZED', 'Not authenticated.');
      }
      
      if (!req.file) {
        throw new ApiError(400, 'BAD_REQUEST', 'No image provided.');
      }

      // 1. Upload to Cloudflare R2 ('prescriptions' folder)
      let publicUrl: string;
      try {
        publicUrl = await StorageService.uploadBuffer(
          'prescriptions',
          `${userId}-${req.file.originalname}`,
          req.file.buffer,
          req.file.mimetype
        );
      } catch (uploadError) {
        console.error('Prescription upload to R2 failed:', uploadError);
        throw new ApiError(500, 'UPLOAD_FAILED', 'Failed to upload prescription image.');
      }

      // 2. Save reference to PostgreSQL table
      const { data: newPresc, error: dbError } = await supabaseAdmin
        .from('prescriptions')
        .insert({
          user_id: req.user!.id,
          name: req.body?.name || `Upload - ${new Date().toLocaleDateString()}`,
          prescription_type: 'upload',
          details: null,
          image_url: publicUrl,
        })
        .select()
        .single();

      if (dbError) {
        console.error("SUPABASE DB ERROR:", dbError);
        throw new ApiError(500, 'DB_ERROR', dbError?.message || 'Database error occurred.');
      }

      res.status(200).json({
        success: true,
        message: 'Prescription uploaded.',
        data: {
          id: newPresc.id,
          imageUrl: publicUrl,
          image_url: publicUrl,
          ...newPresc,
        },
      });
    } catch (err) {
      next(err);
    }
  }
];

export async function savePrescription(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.id;
    if (!userId) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Not authenticated.');
    }

    const { type, details, imageUrl, prescription_type, name } = req.body; 
    const rawType = (type || prescription_type || (imageUrl ? 'upload' : 'manual')).toString().toLowerCase();
    const finalType = rawType === 'uploaded' ? 'upload' : rawType;

    // Duplicate Prevention (handles both 'upload' and 'uploaded')
    const typeCandidates = (finalType === 'upload' || finalType === 'uploaded')
      ? ['upload', 'uploaded']
      : [finalType];

    const { data: existing } = await supabaseAdmin
      .from('prescriptions')
      .select('*')
      .eq('user_id', userId)
      .in('prescription_type', typeCandidates);

    if (existing && existing.length > 0) {
      if (finalType === 'manual') {
        const isDuplicate = existing.find(p => JSON.stringify(p.details) === JSON.stringify(details));
        if (isDuplicate) {
          return res.status(200).json({ success: true, message: 'Prescription already exists.', data: isDuplicate });
        }
      } else if ((finalType === 'upload' || finalType === 'uploaded') && imageUrl) {
        const isDuplicate = existing.find(p => p.image_url === imageUrl);
        if (isDuplicate) {
          return res.status(200).json({ success: true, message: 'Prescription already exists.', data: isDuplicate });
        }
      }
    }

    const { data: newPrescription, error: dbError } = await supabaseAdmin
      .from('prescriptions')
      .insert({
        user_id: req.user!.id,
        name: name?.trim() || `Prescription - ${new Date().toLocaleDateString()}`,
        prescription_type: finalType,
        details: details || null,
        image_url: imageUrl || null,
      })
      .select()
      .single();

    if (dbError) {
      console.error("SUPABASE DB ERROR:", dbError);
      throw new ApiError(500, 'DB_ERROR', dbError?.message || 'Database error occurred.');
    }

    res.status(200).json({ success: true, message: 'Prescription saved successfully.', data: newPrescription });
  } catch (err) {
    next(err);
  }
}

export async function updateProfile(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.id;
    if (!userId) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Not authenticated.');
    }

    const { fullName, full_name, phone, gender } = req.body; 
    const finalName = fullName !== undefined ? fullName : full_name;

    const updatePayload: Record<string, any> = {
      updated_at: new Date().toISOString(),
    };
    if (finalName !== undefined) updatePayload.full_name = finalName;
    if (phone !== undefined) updatePayload.phone = phone;
    if (gender !== undefined) updatePayload.gender = gender;

    const { error } = await supabaseAdmin
      .from('users')
      .update(updatePayload)
      .eq('id', userId);

    if (error) {
      throw new ApiError(500, 'UPDATE_FAILED', error.message || 'Failed to update profile.');
    }

    res.status(200).json({
      success: true,
      message: 'Profile updated successfully.',
      data: {
        id: userId,
        full_name: finalName,
        phone,
        gender,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function getPrescription(req: Request, res: Response, next: NextFunction) {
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
      throw new ApiError(500, 'DB_ERROR', 'Failed to fetch prescription.');
    }

    const prescriptions = (data || []).map((d: any) => ({
      id: d.id,
      type: d.prescription_type,
      details: d.details,
      imageUrl: d.image_url,
      name: d.name,
      createdAt: d.created_at
    }));

    res.status(200).json({ 
      success: true, 
      message: 'Prescriptions fetched.', 
      data: prescriptions
    });
  } catch (err) {
    next(err);
  }
}

export async function updatePrescription(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.id;
    if (!userId) {
      throw new ApiError(401, 'UNAUTHORIZED', 'Not authenticated.');
    }

    const { id } = req.params;
    const { details, name } = req.body;

    if (!id) {
      throw new ApiError(400, 'BAD_REQUEST', 'Prescription ID is required.');
    }

    const { error: dbError } = await supabaseAdmin
      .from('prescriptions')
      .update({
        details: details,
        name: name || null,
        updated_at: new Date().toISOString()
      })
      .eq('user_id', userId)
      .eq('id', id)
      .select()
      .single();

    if (dbError) {
      console.error("SUPABASE DB ERROR:", dbError);
      throw new ApiError(500, 'DB_ERROR', dbError?.message || 'Database error occurred.');
    }

    res.status(200).json({ success: true, message: 'Prescription updated successfully.', data: {} });
  } catch (err) {
    next(err);
  }
}
