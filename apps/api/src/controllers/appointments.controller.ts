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
    let branchAddress = 'Shop no 3, Ground Floor, Solitaire Business Hub, nearby Neco Garden Road, Clover Park, Viman Nagar, Pune, Maharashtra 411014';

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
      const ownerEmailHtml = `
        <div style="font-family: Arial, -apple-system, BlinkMacSystemFont, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e5e7eb; border-radius: 8px; overflow: hidden;">
          <div style="background: #5B1B32; padding: 20px; text-align: center;">
            <h1 style="color: #ffffff; margin: 0; font-size: 20px; font-weight: 700; letter-spacing: 0.5px;">SECOND EYE OPTICALS &amp; CLINIC</h1>
            <p style="color: #f3e8eb; margin: 5px 0 0 0; font-size: 12px; text-transform: uppercase; letter-spacing: 1px;">New Eye Examination Booking Alert</p>
          </div>
          <div style="padding: 24px;">
            <h2 style="color: #5B1B32; margin-top: 0; font-size: 16px;">New In-Store Eye Test Booking Details:</h2>
            <table style="width: 100%; border-collapse: collapse; margin: 16px 0; font-size: 14px;">
              <tr style="border-bottom: 1px solid #f3f4f6;">
                <td style="padding: 10px 0; font-weight: bold; width: 160px; color: #4b5563;">Customer Full Name:</td>
                <td style="padding: 10px 0; color: #111827; font-weight: 600;">${patientName}</td>
              </tr>
              <tr style="border-bottom: 1px solid #f3f4f6;">
                <td style="padding: 10px 0; font-weight: bold; color: #4b5563;">10-Digit Mobile Number:</td>
                <td style="padding: 10px 0;"><a href="tel:${patientPhone}" style="color: #5B1B32; font-weight: 600; text-decoration: none;">${patientPhone}</a></td>
              </tr>
              <tr style="border-bottom: 1px solid #f3f4f6;">
                <td style="padding: 10px 0; font-weight: bold; color: #4b5563;">Email Address:</td>
                <td style="padding: 10px 0; color: #111827;">${patientEmail ? `<a href="mailto:${patientEmail}" style="color: #5B1B32; text-decoration: none;">${patientEmail}</a>` : 'Not provided'}</td>
              </tr>
              <tr style="border-bottom: 1px solid #f3f4f6;">
                <td style="padding: 10px 0; font-weight: bold; color: #4b5563;">Preferred Branch:</td>
                <td style="padding: 10px 0; color: #111827; font-weight: 600;">${branchName}<br><span style="font-size: 12px; color: #6b7280; font-weight: normal;">${branchAddress}</span></td>
              </tr>
              <tr style="border-bottom: 1px solid #f3f4f6;">
                <td style="padding: 10px 0; font-weight: bold; color: #4b5563;">Examination Date:</td>
                <td style="padding: 10px 0; color: #5B1B32; font-weight: 700;">${requestedDate}</td>
              </tr>
              <tr>
                <td style="padding: 10px 0; font-weight: bold; color: #4b5563;">Vision Concerns / Symptoms:</td>
                <td style="padding: 10px 0; color: #374151;">${patientConcerns || 'None reported (Routine Checkup)'}</td>
              </tr>
            </table>
            <div style="background: #fdf2f4; border-left: 4px solid #5B1B32; padding: 12px 16px; border-radius: 4px; font-size: 12px; color: #5B1B32; margin-top: 20px;">
              <strong>Action Required:</strong> Please contact the patient at <strong>${patientPhone}</strong> to confirm the exact time slot and optometrist allocation.
            </div>
          </div>
          <div style="background: #f9fafb; padding: 12px 24px; border-top: 1px solid #e5e7eb; font-size: 11px; color: #9ca3af; text-align: center;">
            Booking Ref: ${referenceId} • Received on ${new Date().toLocaleString('en-IN', { timeZone: 'Asia/Kolkata' })}
          </div>
        </div>
      `;

      const { data: ownerEmailData, error: ownerEmailErr } = await resend.emails.send({
        from: 'SecondEye Opticals <appointments@secondeye.in>',
        to: 'secondeye.co@gmail.com',
        subject: `[NEW EYE TEST BOOKING] ${patientName} - ${requestedDate}`,
        html: ownerEmailHtml,
      });
      if (ownerEmailErr) {
        console.error('[Email] Failed to alert owner via email:', ownerEmailErr);
      } else {
        console.log('[Email] Alerted owner of new eye test booking id:', ownerEmailData?.id);
      }
    } catch (emailErr) {
      console.error('[Email] Failed to alert owner via email:', emailErr);
    }

    // 5. Patient Confirmation via Email (Resend)
    if (patientEmail) {
      try {
        const mapsUrl = `https://maps.google.com/?q=${encodeURIComponent(`${branchName}, ${branchAddress}`)}`;
        const customerEmailHtml = `
          <div style="font-family: Arial, -apple-system, BlinkMacSystemFont, sans-serif; max-width: 600px; margin: 0 auto; background: #ffffff; border: 1px solid #e5e7eb; border-radius: 10px; overflow: hidden;">
            <!-- Header -->
            <div style="background: #5B1B32; padding: 24px 20px; text-align: center;">
              <h1 style="color: #ffffff; margin: 0; font-size: 22px; font-weight: 800; letter-spacing: 1px;">SECOND EYE OPTICALS &amp; CLINIC</h1>
              <p style="color: #fce7ef; margin: 6px 0 0 0; font-size: 12px; text-transform: uppercase; letter-spacing: 1.5px;">Precision Clinical Refraction &amp; Eyewear</p>
            </div>

            <!-- Confirmation Banner -->
            <div style="background: #fdf2f4; border-bottom: 2px solid #5B1B32; padding: 18px 24px; text-align: center;">
              <h2 style="color: #5B1B32; margin: 0; font-size: 18px; font-weight: 700;">Your In-Store Eye Test is Scheduled!</h2>
              <p style="color: #701a3d; margin: 6px 0 0 0; font-size: 13px;">Hi ${patientName}, thank you for booking your examination with SecondEye.</p>
            </div>

            <!-- Body -->
            <div style="padding: 24px;">
              <table style="width: 100%; border-collapse: collapse; margin-bottom: 20px; font-size: 14px;">
                <tr style="border-bottom: 1px solid #f3f4f6;">
                  <td style="padding: 10px 0; font-weight: bold; width: 140px; color: #4b5563;">Booking Ref:</td>
                  <td style="padding: 10px 0; color: #111827; font-family: monospace; font-weight: 700;">${referenceId}</td>
                </tr>
                <tr style="border-bottom: 1px solid #f3f4f6;">
                  <td style="padding: 10px 0; font-weight: bold; color: #4b5563;">Appointment Date:</td>
                  <td style="padding: 10px 0; color: #5B1B32; font-weight: 700; font-size: 15px;">${requestedDate}</td>
                </tr>
                <tr style="border-bottom: 1px solid #f3f4f6;">
                  <td style="padding: 10px 0; font-weight: bold; color: #4b5563;">Duration &amp; Service:</td>
                  <td style="padding: 10px 0; color: #15803d; font-weight: 600;">20-minute comprehensive digital refraction by senior optometrists, 100% complimentary</td>
                </tr>
                <tr style="border-bottom: 1px solid #f3f4f6;">
                  <td style="padding: 10px 0; font-weight: bold; color: #4b5563;">Branch Location:</td>
                  <td style="padding: 10px 0; color: #111827;">
                    <strong style="color: #5B1B32; font-size: 14px;">${branchName}</strong><br>
                    <span style="color: #4b5563; font-size: 13px;">${branchAddress}</span>
                    <div style="margin-top: 10px;">
                      <a href="${mapsUrl}" target="_blank" style="display: inline-block; background: #5B1B32; color: #ffffff; text-decoration: none; padding: 7px 15px; border-radius: 6px; font-size: 12px; font-weight: 600;">
                        📍 Open Google Maps Directions
                      </a>
                    </div>
                  </td>
                </tr>
              </table>

              <!-- Clinical What to Expect -->
              <div style="background: #faf5f7; border: 1px solid #f3d6df; border-radius: 8px; padding: 14px 18px; margin-bottom: 20px;">
                <h3 style="color: #5B1B32; margin: 0 0 6px 0; font-size: 13px; font-weight: 700;">What to Expect During Your Eye Test:</h3>
                <ul style="margin: 0; padding-left: 20px; font-size: 12.5px; color: #4b5563; line-height: 1.6;">
                  <li>High-precision digital autorefractor eye examination.</li>
                  <li>Subjective refraction for distant and near optical acuity.</li>
                  <li>Pupillary distance (PD) measurement and lens coating recommendation.</li>
                  <li>Complimentary printed &amp; digital optical prescription record.</li>
                </ul>
              </div>

              <!-- Store Support Contacts -->
              <div style="border-top: 1px solid #e5e7eb; padding-top: 16px; font-size: 13px; color: #4b5563; text-align: center;">
                <p style="margin: 0 0 6px 0; font-weight: 600; color: #111827;">Questions or Need to Reschedule?</p>
                <p style="margin: 0; font-size: 13px;">
                  📞 Mobile: <a href="tel:+917030654027" style="color: #5B1B32; font-weight: 700; text-decoration: none;">+91 70306 54027</a><br>
                  ✉️ Email: <a href="mailto:secondeye.co@gmail.com" style="color: #5B1B32; font-weight: 600; text-decoration: none;">secondeye.co@gmail.com</a>
                </p>
              </div>
            </div>

            <!-- Footer -->
            <div style="background: #f9fafb; padding: 14px 20px; text-align: center; border-top: 1px solid #e5e7eb; font-size: 11px; color: #9ca3af;">
              SecondEye Opticals &amp; Clinic • Viman Nagar, Pune, Maharashtra 411014<br>
              Explore styles online: <a href="https://secondeye.co" style="color: #5B1B32; text-decoration: none; font-weight: 600;">secondeye.co</a>
            </div>
          </div>
        `;

        const { data: custEmailData, error: custEmailErr } = await resend.emails.send({
          from: 'SecondEye Opticals <appointments@secondeye.in>',
          to: patientEmail,
          subject: 'Your In-Store Eye Test is Scheduled at SecondEye!',
          html: customerEmailHtml,
        });
        if (custEmailErr) {
          console.error('[Email] Failed to send customer confirmation email:', custEmailErr);
        } else {
          console.log('[Email] Sent eye test confirmation to customer id:', custEmailData?.id);
        }
      } catch (custEmailErr) {
        console.error('[Email] Failed to send customer confirmation email:', custEmailErr);
      }
    }

    // 6. Patient Confirmation via WhatsApp
    try {
      const customerWhatsAppMessage =
`👓 *SECONDEYE OPTICAL - EYE TEST REQUEST RECEIVED* 👓
Hi ${patientName},

Thank you for booking your computerized eye examination with us!
• *Preferred Branch:* ${branchName}
• *Requested Date:* ${requestedDate}
• *Booking Ref:* ${referenceId}
• *Note:* 20-minute comprehensive digital refraction by senior optometrists, 100% complimentary

Our optometrist / store team will call you shortly at this number to confirm your precise examination time slot.

Store Location: ${branchAddress}
Questions? Reach us at +91 70306 54027 or reply here.`;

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
