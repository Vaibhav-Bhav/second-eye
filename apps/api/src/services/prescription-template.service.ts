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

export function renderPrescriptionHtml(data: PrescriptionPrintData): string {
  const branchName = data.branchName || 'SecondEye Optical — Flagship Store';
  const branchAddress = data.branchAddress || 'F.C. Road, Shivajinagar, Pune, Maharashtra 411004';
  const branchPhone = data.branchPhone || '+91 91722 94410';
  const optometristName = data.optometristName || 'Dr. Mayur (Senior Optometrist)';

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>Prescription Report - ${data.prescriptionNumber}</title>
  <style>
    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
    }
    body {
      font-family: 'Segoe UI', -apple-system, BlinkMacSystemFont, Roboto, Helvetica, Arial, sans-serif;
      color: #1a1a1a;
      background: #f8fafc;
      padding: 30px 20px;
      -webkit-font-smoothing: antialiased;
    }
    .sheet {
      max-width: 800px;
      margin: 0 auto;
      background: #ffffff;
      padding: 40px 48px;
      border-radius: 12px;
      box-shadow: 0 4px 20px rgba(0, 0, 0, 0.08);
      border: 1px solid #e2e8f0;
      position: relative;
    }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      border-bottom: 2px solid #3B0B24;
      padding-bottom: 20px;
      margin-bottom: 24px;
    }
    .brand {
      display: flex;
      flex-direction: column;
    }
    .brand-title {
      font-size: 26px;
      font-weight: 800;
      color: #3B0B24;
      letter-spacing: -0.5px;
      display: flex;
      align-items: center;
      gap: 8px;
    }
    .brand-title span {
      color: #B45309;
    }
    .brand-subtitle {
      font-size: 11px;
      color: #64748b;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 1.5px;
      margin-top: 2px;
    }
    .branch-info {
      text-align: right;
      font-size: 12px;
      color: #475569;
      line-height: 1.5;
      max-width: 320px;
    }
    .branch-info strong {
      color: #0f172a;
      display: block;
      margin-bottom: 2px;
    }

    .report-banner {
      background: #FAF5F0;
      border: 1px solid #F3E8DC;
      border-left: 5px solid #3B0B24;
      border-radius: 8px;
      padding: 12px 18px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      margin-bottom: 24px;
    }
    .report-title {
      font-size: 15px;
      font-weight: 800;
      color: #3B0B24;
      letter-spacing: 0.5px;
      display: flex;
      align-items: center;
      gap: 10px;
    }
    .rx-symbol {
      font-size: 24px;
      font-weight: 900;
      color: #3B0B24;
      font-family: Georgia, serif;
    }
    .report-ref {
      font-size: 12px;
      color: #64748b;
    }
    .report-ref strong {
      color: #0f172a;
      font-family: monospace;
      font-size: 13px;
    }

    .meta-grid {
      display: grid;
      grid-template-columns: repeat(2, 1fr);
      gap: 16px 24px;
      background: #f8fafc;
      padding: 18px 20px;
      border-radius: 8px;
      border: 1px solid #e2e8f0;
      margin-bottom: 28px;
    }
    .meta-item {
      display: flex;
      flex-direction: column;
    }
    .meta-label {
      font-size: 11px;
      font-weight: 600;
      color: #64748b;
      text-transform: uppercase;
      letter-spacing: 0.5px;
      margin-bottom: 2px;
    }
    .meta-value {
      font-size: 14px;
      font-weight: 700;
      color: #0f172a;
    }

    .section-title {
      font-size: 13px;
      font-weight: 800;
      color: #3B0B24;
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
      background: #3B0B24;
      color: #ffffff;
      padding: 10px 12px;
      font-size: 12px;
      font-weight: 700;
      letter-spacing: 0.5px;
      text-transform: uppercase;
    }
    td {
      padding: 12px;
      font-size: 14px;
      border-bottom: 1px solid #e2e8f0;
      font-weight: 500;
      color: #1e293b;
    }
    tr:nth-child(even) td {
      background: #f8fafc;
    }
    .eye-col {
      text-align: left;
      font-weight: 700;
      color: #3B0B24;
      background: #faf5f5 !important;
      padding-left: 16px;
    }
    .power-val {
      font-family: 'Consolas', 'Courier New', monospace;
      font-weight: 700;
      font-size: 14px;
    }

    .notes-box {
      background: #fafaf9;
      border: 1px dashed #d6d3d1;
      border-radius: 8px;
      padding: 14px 18px;
      margin-bottom: 24px;
    }
    .notes-box p {
      font-size: 13px;
      color: #44403c;
      line-height: 1.5;
    }

    .notice {
      background: #eff6ff;
      border: 1px solid #bfdbfe;
      border-radius: 6px;
      padding: 10px 14px;
      font-size: 11.5px;
      color: #1e40af;
      margin-bottom: 32px;
      display: flex;
      align-items: center;
      gap: 8px;
    }

    .footer {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      padding-top: 16px;
      border-top: 1px solid #e2e8f0;
    }
    .sign-box {
      text-align: center;
      width: 220px;
    }
    .sign-line {
      border-bottom: 1px solid #475569;
      margin-bottom: 6px;
      height: 36px;
    }
    .sign-title {
      font-size: 12px;
      font-weight: 700;
      color: #0f172a;
    }
    .sign-sub {
      font-size: 11px;
      color: #64748b;
    }

    .stamp-box {
      width: 140px;
      height: 70px;
      border: 2px dashed #94a3b8;
      border-radius: 6px;
      display: flex;
      align-items: center;
      justify-content: center;
      font-size: 10px;
      color: #94a3b8;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.5px;
    }

    .watermark {
      position: absolute;
      top: 50%;
      left: 50%;
      transform: translate(-50%, -50%) rotate(-30deg);
      font-size: 100px;
      font-weight: 900;
      color: rgba(59, 11, 36, 0.03);
      letter-spacing: 10px;
      pointer-events: none;
      user-select: none;
      font-family: Georgia, serif;
    }

    .print-actions {
      max-width: 800px;
      margin: 0 auto 20px auto;
      display: flex;
      justify-content: flex-end;
      gap: 10px;
    }
    .btn-print {
      background: #3B0B24;
      color: #ffffff;
      border: none;
      padding: 10px 20px;
      border-radius: 6px;
      font-weight: 700;
      font-size: 13px;
      cursor: pointer;
      display: inline-flex;
      align-items: center;
      gap: 6px;
    }
    .btn-print:hover {
      background: #2a081a;
    }

    @media print {
      body {
        background: #ffffff;
        padding: 0;
      }
      .sheet {
        box-shadow: none;
        border: none;
        padding: 0;
        max-width: 100%;
      }
      .print-actions {
        display: none !important;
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
    <div class="watermark">SECONDEYE</div>

    <!-- Header -->
    <div class="header">
      <div class="brand">
        <div class="brand-title">SECONDEYE <span>OPTICAL</span></div>
        <div class="brand-subtitle">Clinical Optometry & Vision Care</div>
      </div>
      <div class="branch-info">
        <strong>${branchName}</strong>
        ${branchAddress}<br>
        Phone: ${branchPhone} | Web: secondeye.co
      </div>
    </div>

    <!-- Banner -->
    <div class="report-banner">
      <div class="report-title">
        <span class="rx-symbol">℞</span>
        OFFICIAL EYE EXAMINATION &amp; PRESCRIPTION REPORT (℞)
      </div>
      <div class="report-ref">
        Report Ref: <strong>${data.prescriptionNumber}</strong>
      </div>
    </div>

    <!-- Patient Details Grid -->
    <div class="meta-grid">
      <div class="meta-item">
        <span class="meta-label">Patient Name</span>
        <span class="meta-value">${data.customerName}</span>
      </div>
      <div class="meta-item">
        <span class="meta-label">Examination Date</span>
        <span class="meta-value">${data.date}</span>
      </div>
      <div class="meta-item">
        <span class="meta-label">Contact Phone</span>
        <span class="meta-value font-mono">${data.customerPhone}</span>
      </div>
      <div class="meta-item">
        <span class="meta-label">Doctor / Optometrist</span>
        <span class="meta-value">${optometristName}</span>
      </div>
    </div>

    <!-- Refraction Power Table -->
    <div class="section-title">Refraction / Optical Powers</div>
    <div class="table-container">
      <table>
        <thead>
          <tr>
            <th style="width: 25%; text-align: left; padding-left: 16px;">Eye</th>
            <th style="width: 15%;">Sphere (SPH)</th>
            <th style="width: 15%;">Cylinder (CYL)</th>
            <th style="width: 15%;">Axis (°)</th>
            <th style="width: 15%;">Near Add (ADD)</th>
            <th style="width: 15%;">PD (mm)</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <td class="eye-col">Right Eye (OD)</td>
            <td class="power-val">${data.sphOd || '0.00'}</td>
            <td class="power-val">${data.cylOd || '0.00'}</td>
            <td class="power-val">${data.axisOd ? `${data.axisOd}°` : '0°'}</td>
            <td class="power-val">${data.addOd || '+0.00'}</td>
            <td class="power-val" rowspan="2" style="background: #ffffff; vertical-align: middle; font-weight: 700;">
              ${data.pd || '64'}
            </td>
          </tr>
          <tr>
            <td class="eye-col">Left Eye (OS)</td>
            <td class="power-val">${data.sphOs || '0.00'}</td>
            <td class="power-val">${data.cylOs || '0.00'}</td>
            <td class="power-val">${data.axisOs ? `${data.axisOs}°` : '0°'}</td>
            <td class="power-val">${data.addOs || '+0.00'}</td>
          </tr>
        </tbody>
      </table>
    </div>

    <!-- Clinical Remarks / Advice -->
    ${data.notes ? `
    <div class="section-title">Clinical Recommendations & Notes</div>
    <div class="notes-box">
      <p>${data.notes}</p>
    </div>
    ` : ''}

    <!-- Validity Notice -->
    <div class="notice">
      <span>ℹ️</span>
      <span><strong>Clinical Notice:</strong> This prescription is valid for 12 months from the date of examination. Recommended for single vision, bifocal, and progressive optical lens manufacturing.</span>
    </div>

    <!-- Footer / Signatures -->
    <div class="footer">
      <div class="stamp-box">
        Clinic Stamp
      </div>
      <div class="sign-box">
        <div class="sign-line"></div>
        <div class="sign-title">${optometristName}</div>
        <div class="sign-sub">Certified Optometrist & Vision Consultant</div>
      </div>
    </div>
  </div>

  <script>
    // Auto trigger print when loaded in window or requested via query param
    if (${Boolean(data.autoPrint)} || window.location.search.includes('print=true') || window.location.search.includes('format=html')) {
      window.onload = function() {
        setTimeout(function() {
          window.print();
        }, 300);
      };
    }
  </script>
</body>
</html>`;
}
