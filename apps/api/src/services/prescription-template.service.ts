import fs from 'fs';
import path from 'path';

export interface PrescriptionPrintData {
  prescriptionNumber: string;
  date: string;
  customerName: string;
  customerPhone: string;
  customerEmail?: string | null;
  branchName?: string;
  branchAddress?: string;
  branchPhone?: string;
  optometristName?: string;
  sphOd: string;
  cylOd: string;
  axisOd: string;
  addOd: string;
  sphOs: string;
  cylOs: string;
  axisOs: string;
  addOs: string;
  pd: string;
  notes?: string | null;
  autoPrint?: boolean;
}

/**
 * Official SecondEye Clinical Examination Slip & Prescription template.
 * Designed with the brand identity (#5B1B32 burgundy accent, clean typography,
 * strictly clinical details — NO tax/billing amounts).
 */
export function renderPrescriptionHtml(data: PrescriptionPrintData): string {
  const clinicName = 'SECOND EYE OPTICALS & CLINIC';
  const clinicAddress =
    data.branchAddress ||
    'Shop no 3, Ground Floor, Solitaire Business Hub, nearby Neco Garden Road, Clover Park, Viman Nagar, Pune, Maharashtra 411014';
  const clinicMobile = data.branchPhone || '+91 70306 54027';
  const clinicEmail = 'secondeye.co@gmail.com';
  const optometristName = data.optometristName || 'Dr. Mayur (Senior Optometrist)';

  const getLogoBase64 = (filename: string, mimeType: string) => {
    const possiblePaths = [
      path.join(process.cwd(), 'apps', 'api', 'public', filename),
      path.join(process.cwd(), 'public', filename),
      path.join(__dirname, '..', '..', 'public', filename),
      path.join(__dirname, '..', '..', '..', 'public', filename),
    ];

    for (const p of possiblePaths) {
      if (fs.existsSync(p)) {
        try {
          return `data:${mimeType};base64,${fs.readFileSync(p).toString('base64')}`;
        } catch {
          // ignore
        }
      }
    }
    return '';
  };

  const headerLogoBase64 =
    getLogoBase64('logo2.jpg', 'image/jpeg') || getLogoBase64('logo.png', 'image/png');

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Eye Examination &amp; Prescription - ${data.prescriptionNumber}</title>
  <link rel="preconnect" href="https://fonts.googleapis.com">
  <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
  <link href="https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@400;500;600;700;800&family=JetBrains+Mono:wght@500;700&display=swap" rel="stylesheet">
  <style>
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
      color: #1e293b;
      background: #f8fafc;
      padding: 30px 16px;
      -webkit-font-smoothing: antialiased;
    }
    .print-actions {
      max-width: 820px;
      margin: 0 auto 16px auto;
      display: flex;
      justify-content: flex-end;
      gap: 12px;
    }
    .btn-print {
      background: #5B1B32;
      color: #ffffff;
      border: none;
      padding: 10px 22px;
      border-radius: 8px;
      font-weight: 700;
      font-size: 13px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 8px;
      box-shadow: 0 2px 8px rgba(91, 27, 50, 0.25);
      transition: background 0.2s ease;
    }
    .btn-print:hover {
      background: #471225;
    }
    .sheet {
      max-width: 820px;
      margin: 0 auto;
      background: #ffffff;
      padding: 40px 48px;
      border-radius: 12px;
      box-shadow: 0 4px 24px rgba(15, 23, 42, 0.08);
      border: 1px solid #e2e8f0;
      position: relative;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 2px solid #5B1B32;
      padding-bottom: 22px;
      margin-bottom: 24px;
    }
    .brand-section {
      display: flex;
      align-items: center;
      gap: 16px;
    }
    .brand-logo {
      height: 60px;
      width: auto;
      object-fit: contain;
    }
    .brand-text h1 {
      font-size: 20px;
      font-weight: 800;
      color: #5B1B32;
      letter-spacing: 0.5px;
      line-height: 1.2;
    }
    .brand-text p {
      font-size: 11px;
      color: #64748b;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 1.2px;
      margin-top: 3px;
    }
    .clinic-details {
      text-align: right;
      font-size: 11.5px;
      color: #475569;
      line-height: 1.5;
      max-width: 340px;
    }
    .clinic-details strong {
      color: #0f172a;
      display: block;
      font-size: 12px;
      margin-bottom: 2px;
    }
    .doc-title-banner {
      text-align: center;
      background: #fdf2f5;
      border: 1px solid #f9dbe3;
      border-radius: 8px;
      padding: 12px 18px;
      margin-bottom: 24px;
    }
    .doc-title {
      font-size: 15px;
      font-weight: 800;
      color: #5B1B32;
      letter-spacing: 1.2px;
      text-transform: uppercase;
    }
    .doc-subtitle {
      font-size: 11px;
      color: #831843;
      font-weight: 600;
      margin-top: 3px;
    }
    .metadata-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 14px 24px;
      background: #f8fafc;
      padding: 18px 22px;
      border-radius: 8px;
      border: 1px solid #e2e8f0;
      margin-bottom: 28px;
    }
    .meta-item {
      display: flex;
      flex-direction: column;
    }
    .meta-label {
      font-size: 10.5px;
      font-weight: 700;
      color: #64748b;
      text-transform: uppercase;
      letter-spacing: 0.6px;
      margin-bottom: 2px;
    }
    .meta-value {
      font-size: 13.5px;
      font-weight: 700;
      color: #0f172a;
    }
    .meta-value.mono {
      font-family: 'JetBrains Mono', monospace;
      color: #5B1B32;
    }
    .section-title {
      font-size: 13px;
      font-weight: 800;
      color: #5B1B32;
      text-transform: uppercase;
      letter-spacing: 0.8px;
      margin-bottom: 10px;
      display: flex;
      align-items: center;
      gap: 6px;
    }
    .table-container {
      margin-bottom: 24px;
      overflow: hidden;
      border-radius: 8px;
      border: 1px solid #cbd5e1;
    }
    table {
      width: 100%;
      border-collapse: collapse;
      text-align: center;
    }
    th {
      background: #5B1B32;
      color: #ffffff;
      padding: 11px 12px;
      font-size: 11.5px;
      font-weight: 700;
      letter-spacing: 0.6px;
      text-transform: uppercase;
    }
    td {
      padding: 13px 12px;
      font-size: 13.5px;
      border-bottom: 1px solid #e2e8f0;
      font-weight: 600;
      color: #1e293b;
    }
    .eye-label-cell {
      text-align: left;
      font-weight: 700;
      color: #5B1B32;
      background: #fdf6f8 !important;
      padding-left: 18px;
    }
    .power-val {
      font-family: 'JetBrains Mono', monospace;
      font-size: 14px;
      color: #0f172a;
    }
    .pd-cell {
      background: #ffffff !important;
      vertical-align: middle;
      font-weight: 800;
      font-family: 'JetBrains Mono', monospace;
      font-size: 15px;
      color: #5B1B32;
      border-left: 1px solid #e2e8f0;
    }
    .remarks-box {
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-left: 4px solid #5B1B32;
      border-radius: 6px;
      padding: 14px 18px;
      margin-bottom: 24px;
    }
    .remarks-title {
      font-size: 11.5px;
      font-weight: 700;
      color: #5B1B32;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin-bottom: 6px;
    }
    .remarks-content {
      font-size: 13px;
      color: #334155;
      line-height: 1.6;
    }
    .clinical-notice {
      background: #f8fafc;
      border: 1px dashed #cbd5e1;
      border-radius: 6px;
      padding: 12px 16px;
      font-size: 11px;
      color: #475569;
      line-height: 1.5;
      margin-bottom: 32px;
      text-align: center;
    }
    .clinical-notice strong {
      color: #1e293b;
    }
    .footer {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      padding-top: 16px;
      border-top: 1px solid #e2e8f0;
    }
    .stamp-box {
      width: 150px;
      height: 75px;
      border: 2px dashed #cbd5e1;
      border-radius: 6px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 10px;
      color: #94a3b8;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      text-align: center;
      padding: 4px;
    }
    .signature-box {
      text-align: center;
      width: 240px;
    }
    .sign-line {
      border-bottom: 1px solid #334155;
      margin-bottom: 6px;
      height: 40px;
    }
    .sign-name {
      font-size: 13px;
      font-weight: 700;
      color: #0f172a;
    }
    .sign-role {
      font-size: 11px;
      color: #64748b;
      margin-top: 1px;
    }
    @media print {
      body {
        background: #ffffff;
        padding: 0;
      }
      .print-actions {
        display: none !important;
      }
      .sheet {
        box-shadow: none;
        border: none;
        padding: 20px 24px;
        max-width: 100%;
      }
    }
  </style>
</head>
<body>
  <div class="print-actions">
    <button class="btn-print" onclick="window.print()">
      🖨️ Print Prescription Slip
    </button>
  </div>

  <div class="sheet">
    <!-- Header -->
    <div class="header">
      <div class="brand-section">
        ${
          headerLogoBase64
            ? `<img src="${headerLogoBase64}" alt="Second Eye" class="brand-logo" />`
            : ''
        }
        <div class="brand-text">
          <h1>${clinicName}</h1>
          <p>Clinical Optometry &amp; Vision Care</p>
        </div>
      </div>
      <div class="clinic-details">
        <strong>Viman Nagar Clinic</strong>
        ${clinicAddress}<br>
        Mobile: ${clinicMobile} | Email: ${clinicEmail}
      </div>
    </div>

    <!-- Document Title -->
    <div class="doc-title-banner">
      <div class="doc-title">COMPLIMENTARY EYE EXAMINATION &amp; PRESCRIPTION</div>
      <div class="doc-subtitle">Visual Acuity Assessment Record</div>
    </div>

    <!-- Metadata Block -->
    <div class="metadata-grid">
      <div class="meta-item">
        <span class="meta-label">Report Ref #</span>
        <span class="meta-value mono">${data.prescriptionNumber}</span>
      </div>
      <div class="meta-item">
        <span class="meta-label">Examination Date</span>
        <span class="meta-value">${data.date}</span>
      </div>
      <div class="meta-item">
        <span class="meta-label">Patient Name</span>
        <span class="meta-value">${data.customerName}</span>
      </div>
      <div class="meta-item">
        <span class="meta-label">Contact Mobile &amp; Email</span>
        <span class="meta-value">${data.customerPhone}${data.customerEmail ? ` • ${data.customerEmail}` : ''}</span>
      </div>
      <div class="meta-item" style="grid-column: span 2;">
        <span class="meta-label">Examining Optometrist</span>
        <span class="meta-value">${optometristName}</span>
      </div>
    </div>

    <!-- Clinical Refraction Table -->
    <div class="section-title">Clinical Refraction Powers</div>
    <div class="table-container">
      <table>
        <thead>
          <tr>
            <th style="width: 24%; text-align: left; padding-left: 18px;">Eye</th>
            <th style="width: 15%;">Sphere (SPH)</th>
            <th style="width: 15%;">Cylinder (CYL)</th>
            <th style="width: 15%;">Axis (°)</th>
            <th style="width: 15%;">Near Add (ADD)</th>
            <th style="width: 16%;">PD (mm)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td class="eye-label-cell">OD (Right Eye)</td>
            <td class="power-val">${data.sphOd || '0.00'}</td>
            <td class="power-val">${data.cylOd || '0.00'}</td>
            <td class="power-val">${data.axisOd ? `${data.axisOd}°` : '0°'}</td>
            <td class="power-val">${data.addOd || '+0.00'}</td>
            <td class="pd-cell" rowspan="2">
              ${data.pd ? `${data.pd} mm` : '—'}
            </td>
          </tr>
          <tr>
            <td class="eye-label-cell">OS (Left Eye)</td>
            <td class="power-val">${data.sphOs || '0.00'}</td>
            <td class="power-val">${data.cylOs || '0.00'}</td>
            <td class="power-val">${data.axisOs ? `${data.axisOs}°` : '0°'}</td>
            <td class="power-val">${data.addOs || '+0.00'}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Clinical Remarks & Recommendations -->
    <div class="remarks-box">
      <div class="remarks-title">Clinical Remarks &amp; Recommendations</div>
      <div class="remarks-content">
        ${
          data.notes?.trim()
            ? data.notes
            : 'Standard optical visual acuity check complete. Single vision or progressive anti-glare blue cut lenses recommended for daily digital screen usage and comfortable focus.'
        }
      </div>
    </div>

    <!-- Clinical Notice -->
    <div class="clinical-notice">
      <strong>Clinical Notice:</strong> This examination represents a visual acuity refraction assessment. For medical pathology or ocular diseases, consult an ophthalmologist.
    </div>

    <!-- Footer: Signatures & Stamp -->
    <div class="footer">
      <div class="stamp-box">
        Official Clinic Stamp Area
      </div>
      <div class="signature-box">
        <div class="sign-line"></div>
        <div class="sign-name">${optometristName}</div>
        <div class="sign-role">Senior Optometrist &amp; Optical Consultant</div>
      </div>
    </div>
  </div>

  <script>
    if (${Boolean(data.autoPrint)} || window.location.search.includes('print=true')) {
      window.onload = function() {
        setTimeout(function() {
          window.print();
        }, 350);
      };
    }
  </script>
</body>
</html>`;
}
