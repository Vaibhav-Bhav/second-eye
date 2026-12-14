import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { ApiError } from '../middleware/error.middleware';
import { NotificationService, resend } from '../services/notification.service';
import { renderPrescriptionHtml } from '../services/prescription-template.service';
import { renderHtmlToPdfBuffer } from '../services/pdf.service';
import { StorageService } from '../services/storage.service';
import { sendPrescriptionEmail } from '../services/email.service';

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
    let finalImage = imageUrl || image_url || null;

    if (req.file) {
      try {
        finalImage = await StorageService.uploadBuffer(
          'prescriptions',
          `${userId}-${req.file.originalname}`,
          req.file.buffer,
          req.file.mimetype
        );
      } catch (uploadErr) {
        console.error('Prescription file upload to R2 failed:', uploadErr);
        throw new ApiError(500, 'UPLOAD_FAILED', 'Failed to upload prescription image.');
      }
    }

    const rawType = (type || prescription_type || (finalImage ? 'upload' : 'manual')).toString().toLowerCase();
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
      } else if ((finalType === 'upload' || finalType === 'uploaded') && finalImage) {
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
    if (rx.image_url && (rx.prescription_type === 'upload' || rx.prescription_type === 'uploaded')) {
      try {
        await StorageService.deleteFile(rx.image_url);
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

// POST /api/v1/prescriptions/upload - Dedicated endpoint for customer slips/images to folder 'prescriptions'
export async function uploadPrescription(req: Request, res: Response, next: NextFunction) {
  try {
    const userId = req.user?.id || null;

    if (!req.file) {
      throw new ApiError(400, 'BAD_REQUEST', 'No image provided.');
    }

    const filePrefix = userId ? userId : `guest-${Date.now()}`;
    const cleanOrigName = (req.file.originalname || 'prescription.jpg').replace(/[^a-zA-Z0-9.-]/g, '_');
    const fileName = `${filePrefix}-${cleanOrigName}`;

    let publicUrl: string;
    try {
      publicUrl = await StorageService.uploadBuffer(
        'prescriptions',
        fileName,
        req.file.buffer,
        req.file.mimetype
      );
    } catch (uploadError) {
      console.error('Prescription upload to R2 failed:', uploadError);
      throw new ApiError(500, 'UPLOAD_FAILED', 'Failed to upload prescription image.');
    }

    let newPresc: any = null;
    if (userId) {
      const { data, error: dbError } = await supabaseAdmin
        .from('prescriptions')
        .insert({
          user_id: userId,
          name: req.body?.name || `Upload - ${new Date().toLocaleDateString()}`,
          prescription_type: 'upload',
          details: null,
          image_url: publicUrl,
        })
        .select()
        .single();

      if (dbError) {
        console.warn('Optional prescription DB insert warning:', dbError);
      } else {
        newPresc = data;
      }
    }

    res.status(200).json({
      success: true,
      message: 'Prescription uploaded.',
      data: {
        id: newPresc?.id || null,
        imageUrl: publicUrl,
        image_url: publicUrl,
        publicUrl,
        ...(newPresc || {}),
      },
    });
  } catch (err) {
    next(err);
  }
}

// ── POST /api/v1/prescriptions/walk-in ────────────────────────────────
export async function createWalkinPrescription(req: Request, res: Response, next: NextFunction) {
  try {
    const {
      customer_name,
      customer_phone,
      customer_email,
      branch_id,
      optometrist_name,
      sph_od,
      cyl_od,
      axis_od,
      add_od,
      sph_os,
      cyl_os,
      axis_os,
      add_os,
      pd,
      notes,
    } = req.body;

    if (!customer_name?.trim()) {
      throw new ApiError(400, 'BAD_REQUEST', 'Customer full name is required.');
    }
    if (!customer_phone?.trim()) {
      throw new ApiError(400, 'BAD_REQUEST', 'Customer phone number is required.');
    }

    const cleanPhone = customer_phone.trim().replace(/\D/g, '');
    if (cleanPhone.length < 10) {
      throw new ApiError(400, 'BAD_REQUEST', 'Please enter a valid 10-digit phone number.');
    }
    const customerPhone = cleanPhone.slice(-10);
    const customerName = customer_name.trim();
    const customerEmail = customer_email?.trim() || null;

    // 1. Check if user with customer_phone exists in users
    let customerId: string | null = null;

    const { data: userByPhone } = await supabaseAdmin
      .from('users')
      .select('id, full_name, email, phone')
      .eq('phone', customerPhone)
      .is('deleted_at', null)
      .limit(1)
      .maybeSingle();

    let existingUser = userByPhone;

    if (!existingUser && customerEmail) {
      const { data: userByEmail } = await supabaseAdmin
        .from('users')
        .select('id, full_name, email, phone')
        .eq('email', customerEmail)
        .is('deleted_at', null)
        .limit(1)
        .maybeSingle();
      existingUser = userByEmail;
    }

    if (existingUser) {
      customerId = existingUser.id;
      const updates: any = {};
      if (!existingUser.phone) updates.phone = customerPhone;
      if (customerEmail && (!existingUser.email || existingUser.email.startsWith('walkin_'))) {
        updates.email = customerEmail;
      }
      if (Object.keys(updates).length > 0) {
        await supabaseAdmin.from('users').update(updates).eq('id', customerId);
      }
    }
    // If no existing user, customerId remains null (walk-in guest)

    // 2. Build prescription details
    const rxDetails = {
      customer_name: customerName,
      customer_phone: customerPhone,
      customer_email: customerEmail,
      branch_id: branch_id || null,
      optometrist_name: optometrist_name?.trim() || 'SecondEye Optometrist',
      sph_od: String(sph_od ?? ''),
      cyl_od: String(cyl_od ?? ''),
      axis_od: String(axis_od ?? ''),
      add_od: String(add_od ?? ''),
      sph_os: String(sph_os ?? ''),
      cyl_os: String(cyl_os ?? ''),
      axis_os: String(axis_os ?? ''),
      add_os: String(add_os ?? ''),
      pd: String(pd ?? ''),
      notes: notes?.trim() || null,
      // Compatibility keys:
      odSph: String(sph_od ?? ''),
      odCyl: String(cyl_od ?? ''),
      odAxis: String(axis_od ?? ''),
      odAdd: String(add_od ?? ''),
      osSph: String(sph_os ?? ''),
      osCyl: String(cyl_os ?? ''),
      osAxis: String(axis_os ?? ''),
      osAdd: String(add_os ?? ''),
    };

    // 3. Insert prescription record
    let newPrescription: any = null;

    const fullPayload: any = {
      user_id: customerId,
      name: `Eye Checkup - ${customerName}`,
      prescription_type: 'manual',
      details: rxDetails,
      customer_name: customerName,
      customer_phone: customerPhone,
      customer_email: customerEmail,
      branch_id: branch_id || null,
      optometrist_name: rxDetails.optometrist_name,
      sph_od: rxDetails.sph_od,
      cyl_od: rxDetails.cyl_od,
      axis_od: rxDetails.axis_od,
      add_od: rxDetails.add_od,
      sph_os: rxDetails.sph_os,
      cyl_os: rxDetails.cyl_os,
      axis_os: rxDetails.axis_os,
      add_os: rxDetails.add_os,
      pd: rxDetails.pd,
      notes: rxDetails.notes,
    };

    let { data: insertedFull, error: fullError } = await supabaseAdmin
      .from('prescriptions')
      .insert(fullPayload)
      .select()
      .maybeSingle();

    // Fallback: If DB enforces user_id NOT NULL constraint, create a shadow profile and retry
    if (fullError && fullError.message?.includes('user_id') && fullError.message?.includes('null')) {
      try {
        const targetEmail = customerEmail ?? `walkin_${customerPhone}@offline.secondeye.local`;
        const tempPassword = `SE_walkin_${Date.now()}_${Math.random().toString(36).slice(2)}`;
        let authUser = null;
        const { data: authData } = await supabaseAdmin.auth.admin.createUser({
          email: targetEmail,
          password: tempPassword,
          email_confirm: true,
        });
        authUser = authData?.user;
        if (authUser) {
          customerId = authUser.id;
          await supabaseAdmin.from('users').upsert({
            id: customerId,
            role_id: '8392c06a-7f67-4346-88df-94ce51b88301',
            full_name: customerName,
            email: targetEmail,
            phone: customerPhone,
            is_active: true,
          });
          fullPayload.user_id = customerId;
          const retry = await supabaseAdmin.from('prescriptions').insert(fullPayload).select().maybeSingle();
          insertedFull = retry.data;
          fullError = retry.error;
        }
      } catch (_) {}
    }

    if (fullError) {
      // Fallback: table doesn't have top-level columns yet, details JSONB stores all fields
      const fallbackPayload: any = {
        user_id: customerId,
        name: `Eye Checkup - ${customerName}`,
        prescription_type: 'manual',
        details: rxDetails,
      };

      const { data: insertedFallback, error: fallbackError } = await supabaseAdmin
        .from('prescriptions')
        .insert(fallbackPayload)
        .select()
        .single();

      if (fallbackError) {
        throw new ApiError(500, 'INSERT_ERROR', fallbackError.message);
      }
      newPrescription = insertedFallback;
    } else {
      newPrescription = insertedFull;
    }

    // 4. Update today's appointment in appointments table if exists
    try {
      const todayStart = new Date();
      todayStart.setHours(0, 0, 0, 0);
      const todayEnd = new Date();
      todayEnd.setHours(23, 59, 59, 999);

      let apptQuery = supabaseAdmin
        .from('appointments')
        .update({ status: 'Completed' })
        .gte('appointment_date', todayStart.toISOString())
        .lte('appointment_date', todayEnd.toISOString());

      if (customerId) {
        apptQuery = apptQuery.or(`phone.eq.${customerPhone},customer_phone.eq.${customerPhone},user_id.eq.${customerId}`);
      } else {
        apptQuery = apptQuery.or(`phone.eq.${customerPhone},customer_phone.eq.${customerPhone}`);
      }
      await apptQuery;
    } catch (_) {
      // Safe no-op if table doesn't exist
    }

    const prescriptionNumber = 'RX-' + newPrescription.id.slice(0, 8).toUpperCase();

    return res.status(201).json({
      success: true,
      message: 'Prescription recorded successfully',
      data: {
        id: newPrescription.id,
        prescriptionId: newPrescription.id,
        prescriptionNumber,
        ...newPrescription,
      },
    });
  } catch (err) {
    next(err);
  }
}

// ── GET /api/v1/prescriptions/:id/print ───────────────────────────────
export async function getPrescriptionPrintHtml(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    if (!id || id === 'undefined' || id === 'null') {
      throw new ApiError(404, 'NOT_FOUND', 'Prescription not found.');
    }

    const { data: rx, error } = await supabaseAdmin
      .from('prescriptions')
      .select(`
        *,
        branches!prescriptions_branch_id_fkey(*),
        users!prescriptions_user_id_fkey(full_name, phone, email)
      `)
      .eq('id', id)
      .maybeSingle();

    if (error || !rx) {
      throw new ApiError(404, 'NOT_FOUND', 'Prescription not found.');
    }

    const d = rx.details || {};
    const customerName = rx.customer_name || d.customer_name || rx.users?.full_name || 'Valued Patient';
    const customerPhone = rx.customer_phone || d.customer_phone || rx.users?.phone || '';
    const customerEmail = rx.customer_email || d.customer_email || rx.users?.email || '';
    const prescriptionNumber = d.prescription_number || `RX-${rx.id.slice(0, 8).toUpperCase()}`;
    const date = new Date(rx.created_at || Date.now()).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

    let branchName = rx.branches?.branch_name || 'SecondEye Optical — Flagship Store';
    let branchAddress = rx.branches
      ? `${rx.branches.address}, ${rx.branches.city}, ${rx.branches.state} ${rx.branches.pincode}`
      : 'Shop no 3, Ground Floor, Solitaire Business Hub, nearby Neco Garden Road, Clover Park, Viman Nagar, Pune, Maharashtra 411014';
    let branchPhone = rx.branches?.phone || '+91 70306 54027';

    const branchId = rx.branch_id || d.branch_id;
    if (!rx.branches && branchId) {
      const { data: branch } = await supabaseAdmin
        .from('branches')
        .select('*')
        .eq('id', branchId)
        .maybeSingle();
      if (branch) {
        branchName = branch.branch_name;
        branchAddress = `${branch.address}, ${branch.city}, ${branch.state} ${branch.pincode}`;
        branchPhone = branch.phone || branchPhone;
      }
    }

    const html = renderPrescriptionHtml({
      prescriptionNumber,
      date,
      customerName,
      customerPhone,
      customerEmail,
      branchName,
      branchAddress,
      branchPhone,
      optometristName: rx.optometrist_name || d.optometrist_name || 'Dr. Mayur (Senior Optometrist)',
      sphOd: rx.sph_od || d.sph_od || d.odSph || '0.00',
      cylOd: rx.cyl_od || d.cyl_od || d.odCyl || '0.00',
      axisOd: rx.axis_od || d.axis_od || d.odAxis || '0',
      addOd: rx.add_od || d.add_od || d.odAdd || '+0.00',
      sphOs: rx.sph_os || d.sph_os || d.osSph || '0.00',
      cylOs: rx.cyl_os || d.cyl_os || d.osCyl || '0.00',
      axisOs: rx.axis_os || d.axis_os || d.osAxis || '0',
      addOs: rx.add_os || d.add_os || d.osAdd || '+0.00',
      pd: rx.pd || d.pd || '',
      notes: rx.notes || d.notes || null,
      autoPrint: req.query.print === 'true',
    });

    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.send(html);
  } catch (err) {
    next(err);
  }
}

// ── POST /api/v1/prescriptions/:id/share ──────────────────────────────
export async function sharePrescription(req: Request, res: Response, next: NextFunction) {
  try {
    const { id } = req.params;
    const { channel } = req.body;

    if (!id || id === 'undefined' || id === 'null') {
      throw new ApiError(404, 'NOT_FOUND', 'Prescription not found.');
    }
    if (!['whatsapp', 'email'].includes(channel)) {
      throw new ApiError(400, 'BAD_REQUEST', 'Channel must be whatsapp or email.');
    }

    const { data: rx, error } = await supabaseAdmin
      .from('prescriptions')
      .select(`
        *,
        branches!prescriptions_branch_id_fkey(*),
        users!prescriptions_user_id_fkey(full_name, phone, email)
      `)
      .eq('id', id)
      .maybeSingle();

    if (error || !rx) {
      throw new ApiError(404, 'NOT_FOUND', 'Prescription not found.');
    }

    const d = rx.details || {};
    const customerName = rx.customer_name || d.customer_name || rx.users?.full_name || 'Valued Patient';
    const customerPhone = rx.customer_phone || d.customer_phone || rx.users?.phone || '';
    const customerEmail = rx.customer_email || d.customer_email || rx.users?.email || '';
    const prescriptionRef = d.prescription_number || `RX-${(rx?.id || '').slice(0, 8).toUpperCase()}`;

    const sph_od = rx.sph_od || d.sph_od || d.odSph || '0.00';
    const cyl_od = rx.cyl_od || d.cyl_od || d.odCyl || '0.00';
    const axis_od = rx.axis_od || d.axis_od || d.odAxis || '0';
    const add_od = rx.add_od || d.add_od || d.odAdd || '+0.00';

    const sph_os = rx.sph_os || d.sph_os || d.osSph || '0.00';
    const cyl_os = rx.cyl_os || d.cyl_os || d.osCyl || '0.00';
    const axis_os = rx.axis_os || d.axis_os || d.osAxis || '0';
    const add_os = rx.add_os || d.add_os || d.osAdd || '+0.00';

    const pd = rx.pd || d.pd || '64';
    const notes = rx.notes || d.notes || '';
    const examDate = new Date(rx.created_at || Date.now()).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });

    let branchName = rx.branches?.branch_name || 'SecondEye Optical — Flagship Store';
    let branchAddress = rx.branches
      ? `${rx.branches.address}, ${rx.branches.city}, ${rx.branches.state} ${rx.branches.pincode}`
      : 'Shop no 3, Ground Floor, Solitaire Business Hub, nearby Neco Garden Road, Clover Park, Viman Nagar, Pune, Maharashtra 411014';
    let branchPhone = rx.branches?.phone || '+91 70306 54027';

    const branchId = rx.branch_id || d.branch_id;
    if (!rx.branches && branchId) {
      const { data: branch } = await supabaseAdmin
        .from('branches')
        .select('*')
        .eq('id', branchId)
        .maybeSingle();
      if (branch) {
        branchName = branch.branch_name;
        branchAddress = `${branch.address}, ${branch.city}, ${branch.state} ${branch.pincode}`;
        branchPhone = branch.phone || branchPhone;
      }
    }

    const optometristName = rx.optometrist_name || d.optometrist_name || 'Dr. Mayur (Senior Optometrist)';
    const rxPdfFilename = `${prescriptionRef}.pdf`;
    let rxPdfUrl: string | null = null;
    try {
      const rxHtml = renderPrescriptionHtml({
        prescriptionNumber: prescriptionRef,
        date: examDate,
        customerName,
        customerPhone,
        customerEmail,
        branchName,
        branchAddress,
        branchPhone,
        optometristName,
        sphOd: sph_od || '0.00',
        cylOd: cyl_od || '0.00',
        axisOd: axis_od || '0',
        addOd: add_od || '+0.00',
        sphOs: sph_os || '0.00',
        cylOs: cyl_os || '0.00',
        axisOs: axis_os || '0',
        addOs: add_os || '+0.00',
        pd: String(pd || ''),
        notes: notes || null,
        autoPrint: false,
      });
      const pdfBuffer = await renderHtmlToPdfBuffer(rxHtml);
      rxPdfUrl = await StorageService.uploadBuffer(
        'prescriptions',
        rxPdfFilename,
        pdfBuffer,
        'application/pdf'
      );
    } catch (pdfErr) {
      console.warn('[PrescriptionController] Failed to render/upload prescription PDF to R2:', pdfErr);
    }

    // ── WhatsApp Channel ──────────────────────────────────────────────────
    if (channel === 'whatsapp') {
      if (!customerPhone) {
        throw new ApiError(400, 'BAD_REQUEST', 'Patient phone number is required to send via WhatsApp.');
      }
      if (!rxPdfUrl) {
        throw new ApiError(500, 'PDF_GENERATION_FAILED', 'Could not generate prescription PDF for WhatsApp delivery.');
      }

      const odPower = `SPH ${sph_od || '0.00'} | CYL ${cyl_od || '0.00'} | AXIS ${axis_od ? `${axis_od}°` : '0°'} | ADD ${add_od || '+0.00'}`;
      const osPower = `SPH ${sph_os || '0.00'} | CYL ${cyl_os || '0.00'} | AXIS ${axis_os ? `${axis_os}°` : '0°'} | ADD ${add_os || '+0.00'}`;

      await NotificationService.sendPrescriptionPdfWhatsApp(customerPhone, {
        pdfUrl: rxPdfUrl,
        filename: rxPdfFilename,
        patientName: customerName,
        prescriptionRef,
        examDate,
        odPower,
        osPower,
        pd: String(pd || '64'),
      });
      console.log(`[WhatsApp] Prescription PDF ${prescriptionRef} sent to ${customerPhone} (${rxPdfUrl})`);
    }

    // ── Email Channel ────────────────────────────────────────────────────
    else if (channel === 'email') {
      if (!customerEmail) {
        throw new ApiError(400, 'BAD_REQUEST', 'Patient email address is required to send via email.');
      }

      await sendPrescriptionEmail({
        customerEmail,
        patientName: customerName,
        prescriptionRef,
        date: examDate,
        branchName,
        branchAddress,
        branchPhone,
        optometristName,
        sphOd: sph_od,
        cylOd: cyl_od,
        axisOd: axis_od,
        addOd: add_od,
        sphOs: sph_os,
        cylOs: cyl_os,
        axisOs: axis_os,
        addOs: add_os,
        pd,
        notes,
        downloadUrl: rxPdfUrl || `https://api.secondeye.in/api/v1/prescriptions/${rx.id}/print`,
      });

      console.log(`[Email] Prescription ${prescriptionRef} sent to ${customerEmail}`);
    }

    res.json({
      success: true,
      message: `Prescription shared successfully via ${channel}.`,
      ...(rxPdfUrl ? { pdfUrl: rxPdfUrl } : {}),
    });
  } catch (err) {
    next(err);
  }
}

// Export camelCase alias for flexible import
export const createWalkInPrescription = createWalkinPrescription;


