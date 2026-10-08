import { Request, Response, NextFunction } from 'express';
import { supabaseAdmin } from '../config/supabase';
import { ApiError } from '../middleware/error.middleware';
import { NotificationService, resend } from '../services/notification.service';

/**
 * POST /api/v1/appointments
 * Records customer eye test appointment request and notifies the store owners & patient.
 */
export async function createAppointment(req: Request, res: Response, next: NextFunction) {
  try {
    const {
      customer_name,
      name,
      phone,
      email,
      branch_id,
      branchId,
      preferred_date,
      preferredDate,
      concerns,
      notes,
    } = req.body;

    const patientName = (customer_name || name || '').trim();
    const patientPhone = (phone || '').trim();
    const patientEmail = (email || '').trim() || null;
    const targetBranchId = branch_id || branchId || null;
    const requestedDate = preferred_date || preferredDate;
    const patientConcerns = (concerns || notes || '').trim() || null;

    if (!patientName || !patientPhone || !requestedDate) {
      throw new ApiError(400, 'BAD_REQUEST', 'Customer name, mobile number, and preferred date are required.');
    }

    // 1. Resolve branch details
    let branchName = 'SecondEye Optical — Pune Flagship';
    let branchAddress = 'F.C. Road, Shivajinagar, Pune, Maharashtra 411004';

    if (targetBranchId) {
      const { data: branch } = await supabaseAdmin
        .from('branches')
        .select('*')
        .eq('id', targetBranchId)
        .maybeSingle();

      if (branch) {
        branchName = branch.branch_name;
        branchAddress = `${branch.address}, ${branch.city}, ${branch.state} ${branch.pincode}`;
      }
    }

    // 2. Insert into appointments table
    const { data: appointment, error: insertError } = await supabaseAdmin
      .from('appointments')
      .insert({
        customer_name: patientName,
        phone: patientPhone,
        email: patientEmail,
        branch_id: targetBranchId,
        preferred_date: requestedDate,
        concerns: patientConcerns,
        status: 'Pending',
      })
      .select()
      .single();

    if (insertError) {
      console.error('[AppointmentController] Insert error:', insertError);
      throw new ApiError(500, 'INSERT_ERROR', insertError.message);
    }

    const referenceId = `APT-${appointment.id.slice(0, 8).toUpperCase()}`;

    // 3. Alert Store Owner via WhatsApp
    const ownerWhatsAppMessage =
`🚨 *NEW EYE TEST APPOINTMENT REQUEST* 🚨
• Customer: ${patientName}
• Phone: ${patientPhone}
• Branch: ${branchName}
• Requested Date: ${requestedDate}
• Concerns: ${patientConcerns || 'None specified'}
• Reference: ${referenceId}`;

    const ownerNumbers = [
      process.env.OWNER_WHATSAPP_NUMBER_1,
      process.env.OWNER_WHATSAPP_NUMBER_2,
    ].filter(Boolean) as string[];

    for (const num of ownerNumbers) {
      try {
        await NotificationService.sendTextMessage(num, ownerWhatsAppMessage);
      } catch (err) {
        console.error(`[WhatsApp] Failed to alert owner at ${num}:`, err);
      }
    }

    // 4. Alert Store Owner via Email (secondeye.co@gmail.com)
    try {
      const emailHtml = `
        <div style="font-family: Arial, sans-serif; max-width: 600px; margin: 0 auto; padding: 20px; border: 1px solid #e5e7eb; border-radius: 8px;">
          <h2 style="color: #3B0B24; margin-top: 0;">🚨 New Eye Examination Request</h2>
          <p style="font-size: 14px; color: #555;">A patient has submitted an eye test appointment request on secondeye.co:</p>
          <table style="width: 100%; border-collapse: collapse; margin: 20px 0; font-size: 14px;">
            <tr style="border-bottom: 1px solid #f3f4f6;">
              <td style="padding: 8px 0; font-weight: bold; width: 140px;">Patient Name:</td>
              <td style="padding: 8px 0;">${patientName}</td>
            </tr>
            <tr style="border-bottom: 1px solid #f3f4f6;">
              <td style="padding: 8px 0; font-weight: bold;">Mobile Phone:</td>
              <td style="padding: 8px 0;"><a href="tel:${patientPhone}">${patientPhone}</a></td>
            </tr>
            ${patientEmail ? `
            <tr style="border-bottom: 1px solid #f3f4f6;">
              <td style="padding: 8px 0; font-weight: bold;">Email:</td>
              <td style="padding: 8px 0;"><a href="mailto:${patientEmail}">${patientEmail}</a></td>
            </tr>` : ''}
            <tr style="border-bottom: 1px solid #f3f4f6;">
              <td style="padding: 8px 0; font-weight: bold;">Preferred Branch:</td>
              <td style="padding: 8px 0;">${branchName} (${branchAddress})</td>
            </tr>
            <tr style="border-bottom: 1px solid #f3f4f6;">
              <td style="padding: 8px 0; font-weight: bold;">Requested Date:</td>
              <td style="padding: 8px 0; color: #3B0B24; font-weight: bold;">${requestedDate}</td>
            </tr>
            <tr>
              <td style="padding: 8px 0; font-weight: bold;">Notes / Concerns:</td>
              <td style="padding: 8px 0; color: #666;">${patientConcerns || 'None specified'}</td>
            </tr>
          </table>
          <p style="font-size: 12px; color: #888; border-top: 1px solid #eee; padding-top: 12px;">
            Appointment Ref: ${referenceId} • Received on ${new Date().toLocaleString('en-IN')}
          </p>
        </div>
      `;

      await resend.emails.send({
        from: 'SecondEye Optical <onboarding@resend.dev>',
        to: 'secondeye.co@gmail.com',
        subject: `🚨 New Eye Test Request: ${patientName} (${branchName})`,
        html: emailHtml,
      });
    } catch (emailErr) {
      console.error('[Email] Failed to alert owner via email:', emailErr);
    }

    // 5. Patient Confirmation via WhatsApp
    try {
      const customerWhatsAppMessage =
`👓 *SECONDEYE OPTICAL - EYE TEST REQUEST RECEIVED* 👓
Hi ${patientName},

Thank you for booking your computerized eye examination with us!
• *Preferred Branch:* ${branchName}
• *Requested Date:* ${requestedDate}
• *Booking Ref:* ${referenceId}

Our optometrist / store team will call you shortly at this number to confirm your precise examination time slot.

Store Location: ${branchAddress}
Questions? Reach us at +91 91722 94410 or reply here.`;

      await NotificationService.sendTextMessage(patientPhone, customerWhatsAppMessage);
    } catch (waCustErr) {
      console.error('[WhatsApp] Failed to send customer confirmation:', waCustErr);
    }

    res.status(201).json({
      success: true,
      message: 'Eye test appointment request received. Our team will contact you shortly.',
      data: {
        id: appointment.id,
        reference: referenceId,
        customerName: patientName,
        phone: patientPhone,
        preferredDate: requestedDate,
        branchName,
        branchAddress,
        status: appointment.status,
      },
    });
  } catch (err) {
    next(err);
  }
}

/**
 * GET /api/v1/appointments
 * List appointments for admin / staff management
 */
export async function listAppointments(req: Request, res: Response, next: NextFunction) {
  try {
    const { branch_id, status } = req.query;

    let query = supabaseAdmin
      .from('appointments')
      .select('*, branches!appointments_branch_id_fkey(branch_name, city)')
      .order('created_at', { ascending: false });

    if (branch_id) {
      query = query.eq('branch_id', branch_id);
    }
    if (status) {
      query = query.eq('status', status);
    }

    const { data, error } = await query;
    if (error) throw new ApiError(500, 'QUERY_ERROR', error.message);

    res.json({
      success: true,
      message: 'Appointments retrieved successfully',
      data: data || [],
    });
  } catch (err) {
    next(err);
  }
}
