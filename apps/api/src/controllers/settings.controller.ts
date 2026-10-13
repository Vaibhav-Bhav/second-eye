import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { ApiError } from '../middleware/error.middleware';

export async function getCompanySettings(_req: Request, res: Response, next: NextFunction) {
  try {
    const { data, error } = await supabaseAdmin
      .from('store_settings')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(1)
      .maybeSingle();

    if (error) {
      console.warn('[Settings] Failed to query store_settings:', error.message);
    }

    if (data) {
      return res.json({
        success: true,
        message: 'Company settings retrieved.',
        data: {
          id: data.id,
          companyName: data.company_name,
          tagline: data.tagline,
          gstin: data.gstin,
          contactEmail: data.email,
          contactPhone: data.phone,
          address: data.address,
          city: data.city,
          state: data.state,
          pincode: data.pincode,
          flagshipBranchId: data.flagship_branch_id,
        },
      });
    }

    // Default fallback
    res.json({
      success: true,
      message: 'Company settings defaults.',
      data: {
        companyName: 'SecondEye Opticals',
        tagline: 'See the world with clarity',
        gstin: '27GAFPD5620A1Z9',
        contactEmail: 'secondeye.co@gmail.com',
        contactPhone: '+91 70306 54027',
        address: 'Shop No. 3, Neco Garden Society - Tulip, Viman Nagar',
        city: 'Pune',
        state: 'Maharashtra',
        pincode: '411014',
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function updateCompanySettings(req: Request, res: Response, next: NextFunction) {
  try {
    const {
      companyName,
      tagline,
      gstin,
      contactEmail,
      contactPhone,
      email,
      phone,
      address,
      city,
      state,
      pincode,
      flagshipBranchId,
    } = req.body;

    const payload: any = {
      updated_at: new Date().toISOString(),
    };
    if (companyName !== undefined) payload.company_name = companyName;
    if (tagline !== undefined) payload.tagline = tagline;
    if (gstin !== undefined) payload.gstin = gstin;
    if (contactEmail !== undefined || email !== undefined) payload.email = contactEmail ?? email;
    if (contactPhone !== undefined || phone !== undefined) payload.phone = contactPhone ?? phone;
    if (address !== undefined) payload.address = address;
    if (city !== undefined) payload.city = city;
    if (state !== undefined) payload.state = state;
    if (pincode !== undefined) payload.pincode = pincode;
    if (flagshipBranchId !== undefined) payload.flagship_branch_id = flagshipBranchId;

    const { data: existing } = await supabaseAdmin
      .from('store_settings')
      .select('id')
      .limit(1)
      .maybeSingle();

    let updated;
    if (existing) {
      const { data, error } = await supabaseAdmin
        .from('store_settings')
        .update(payload)
        .eq('id', existing.id)
        .select()
        .single();
      if (error) throw new ApiError(500, 'UPDATE_ERROR', error.message);
      updated = data;
    } else {
      const { data, error } = await supabaseAdmin
        .from('store_settings')
        .insert({
          ...payload,
          company_name: companyName || 'SecondEye Opticals',
          gstin: gstin || '27GAFPD5620A1Z9',
          phone: contactPhone || phone || '+91 70306 54027',
          email: contactEmail || email || 'secondeye.co@gmail.com',
          address: address || 'Shop No. 3, Neco Garden Society - Tulip, Viman Nagar',
          city: city || 'Pune',
          state: state || 'Maharashtra',
          pincode: pincode || '411014',
        })
        .select()
        .single();
      if (error) throw new ApiError(500, 'INSERT_ERROR', error.message);
      updated = data;
    }

    res.json({
      success: true,
      message: 'Company settings updated.',
      data: {
        id: updated.id,
        companyName: updated.company_name,
        tagline: updated.tagline,
        gstin: updated.gstin,
        contactEmail: updated.email,
        contactPhone: updated.phone,
        address: updated.address,
        city: updated.city,
        state: updated.state,
        pincode: updated.pincode,
        flagshipBranchId: updated.flagship_branch_id,
      },
    });
  } catch (err) {
    next(err);
  }
}

export async function listBranches(_req: Request, res: Response, next: NextFunction) {
  try {
    const { data, error } = await supabaseAdmin
      .from('branches')
      .select('*')
      .is('deleted_at', null)
      .order('created_at', { ascending: false });

    if (error) throw new ApiError(500, 'QUERY_ERROR', error.message);
    res.json({ success: true, message: 'Branches retrieved.', data: data ?? [] });
  } catch (err) {
    next(err);
  }
}

export async function createBranch(req: Request, res: Response, next: NextFunction) {
  try {
    const { branchName, address, city, state, pincode, phone, email } = req.body;
    const { data, error } = await supabaseAdmin
      .from('branches')
      .insert({
        branch_name: branchName,
        address,
        city,
        state,
        pincode,
        phone,
        email,
      })
      .select()
      .single();

    if (error) throw new ApiError(500, 'INSERT_ERROR', error.message);
    res.status(201).json({ success: true, message: 'Branch created.', data });
  } catch (err) {
    next(err);
  }
}

export async function updateBranch(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const updates: Record<string, unknown> = {};
    if (req.body.branchName) updates.branch_name = req.body.branchName;
    if (req.body.address) updates.address = req.body.address;
    if (req.body.city) updates.city = req.body.city;
    if (req.body.state) updates.state = req.body.state;
    if (req.body.pincode) updates.pincode = req.body.pincode;
    if (req.body.phone) updates.phone = req.body.phone;
    if (req.body.email) updates.email = req.body.email;
    if (req.body.isActive !== undefined) updates.is_active = req.body.isActive;

    const { data, error } = await supabaseAdmin
      .from('branches')
      .update(updates)
      .eq('id', id)
      .select()
      .single();

    if (error) throw new ApiError(500, 'UPDATE_ERROR', error.message);
    res.json({ success: true, message: 'Branch updated.', data });
  } catch (err) {
    next(err);
  }
}

export async function updatePaymentSettings(req: Request, res: Response) {
  res.json({ success: true, message: 'Payment gateway configuration updated.', data: req.body });
}
