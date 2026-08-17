import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { ApiError } from '../middleware/error.middleware';

export async function getCompanySettings(_req: Request, res: Response) {
  // Return company defaults
  res.json({
    success: true,
    message: 'Company settings.',
    data: {
      companyName: 'SecondEye Opticals',
      tagline: 'See the world with clarity',
      contactEmail: 'contact@secondeye.in',
      contactPhone: '+91 98765 43210',
      address: '123 Optical Lane, Suite 100',
      city: 'Hyderabad',
      state: 'Telangana',
      pincode: '500001',
      gstin: '36AAAAA0000A1Z5',
    },
  });
}

export async function updateCompanySettings(req: Request, res: Response) {
  res.json({ success: true, message: 'Company settings updated.', data: req.body });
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
