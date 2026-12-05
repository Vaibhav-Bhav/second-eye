import React from 'react';
import LegalPageLayout, { TocSection } from '../components/legal/LegalPageLayout';
import {
  ShieldCheck,
  Lock,
  Camera,
  Eye,
  Server,
  FileText,
  UserCheck,
  Clock,
  AlertCircle,
  ExternalLink,
  CheckCircle2,
} from 'lucide-react';

const sections: TocSection[] = [
  { id: 'who-we-are', title: '1. Who We Are & Business Scope', badge: 'Entity' },
  { id: 'information-collected', title: '2. Information We Collect', badge: 'Data' },
  { id: 'how-we-use', title: '3. How We Use Information', badge: 'Usage' },
  { id: 'vto-camera-access', title: '4. Virtual Try-On & Camera Access', badge: 'VTO' },
  { id: 'cookies', title: '5. Cookies & Similar Technologies', badge: 'Cookies' },
  { id: 'third-party-sharing', title: '6. Third-Party Sharing & Service Providers', badge: 'Sharing' },
  { id: 'children-data', title: '7. Children’s Data & DPDP Act 2023', badge: 'DPDP' },
  { id: 'retention-cert-in', title: '8. Data Retention & CERT-In Compliance', badge: 'CERT-In' },
  { id: 'security-storage', title: '9. Data Security & Cloudflare R2 Storage', badge: 'Security' },
  { id: 'user-rights-grievance', title: '10. User Rights & Grievance Redressal', badge: 'Rights' },
];

const highlights = [
  {
    icon: <ShieldCheck className="w-5 h-5" />,
    label: 'DPDP Act 2023 Compliant',
    sublabel: 'Full citizen data rights & consent',
  },
  {
    icon: <Camera className="w-5 h-5" />,
    label: 'Zero VTO Video Storage',
    sublabel: 'Ephemeral browser-only 3D face mesh',
  },
  {
    icon: <Lock className="w-5 h-5" />,
    label: 'Cloudflare R2 Encrypted',
    sublabel: 'AES-256 encrypted digital storage',
  },
  {
    icon: <Clock className="w-5 h-5" />,
    label: '48h Grievance Redressal SLA',
    sublabel: 'Resolution within 30 statutory days',
  },
];

export default function PrivacyPolicy() {
  return (
    <LegalPageLayout
      title="Privacy Policy"
      subtitle="How SecondEye collects, processes, encrypts, and safeguards your personal, optical, and biometric simulation data in full compliance with Indian privacy laws."
      documentCategory="Statutory Privacy Disclosure"
      lastUpdated="December 5, 2026"
      effectiveDate="October 7, 2026"
      sections={sections}
      highlights={highlights}
    >
      {/* ── Section 1: Who We Are & Business Scope ────────────────────── */}
      <section id="who-we-are" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
          <span className="font-mono text-sm font-bold text-[#D4AF37]">01</span>
          <h2 className="font-display text-2xl font-bold text-[#3D0324] m-0">
            Who We Are & Business Scope
          </h2>
        </div>
        <p className="text-gray-700 leading-relaxed">
          SecondEye (“<strong>SecondEye</strong>”, “<strong>we</strong>”, “<strong>us</strong>”, or “<strong>our</strong>”)
          operates the optical e-commerce platform hosted at <code>secondeye.in</code> and <code>secondeye.co</code>,
          alongside our authorized retail optical store locations across Pune, Maharashtra, India. We are a premier
          omnichannel eyewear enterprise dedicated to offering precision corrective eyeglasses, designer sunglasses,
          blue-light filter computer glasses, contact lenses, computerized eye tests, and digital optical dispensing services.
        </p>
        <p className="text-gray-700 leading-relaxed">
          This Privacy Policy describes our practices regarding the collection, handling, storage, transfer, and protection
          of your personal and sensitive data when you browse our website, interact with our Virtual Try-On (VTO) tools,
          order customized prescription lenses, book in-store eye checkups, or visit our retail locations.
        </p>

        <div className="p-4 rounded-xl bg-[#F5F2E8] border border-gray-200 text-xs text-gray-700 space-y-1">
          <p className="font-bold text-[#3D0324]">Official Corporate Contact Details:</p>
          <p>• <strong>Entity:</strong> SecondEye Opticals</p>
          <p>• <strong>Registered Premises:</strong> Neco Garden, Viman Nagar, Pune, Maharashtra 411014, India</p>
          <p>• <strong>Electronic Mail:</strong> <a href="mailto:secondeye.co@gmail.com" className="text-[#3D0324] underline">secondeye.co@gmail.com</a></p>
          <p>• <strong>Customer Care / WhatsApp Support:</strong> +91 7030654027</p>
        </div>
      </section>

      {/* ── Section 2: Information We Collect ─────────────────────────── */}
      <section id="information-collected" className="scroll-mt-24 space-y-6">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
          <span className="font-mono text-sm font-bold text-[#D4AF37]">02</span>
          <h2 className="font-display text-2xl font-bold text-[#3D0324] m-0">
            Information We Collect
          </h2>
        </div>
        <p className="text-gray-700 leading-relaxed">
          To provide precision corrective optics and fulfill regulatory requirements governing prescription eyewear in
          India, we collect specific categories of personal, optical, and technical data:
        </p>

        <div className="space-y-4">
          {/* Subsection A */}
          <div className="p-5 rounded-xl border border-gray-200 bg-white shadow-sm space-y-2">
            <h3 className="font-display text-base font-bold text-[#3D0324] flex items-center gap-2 m-0">
              <UserCheck className="w-4 h-4 text-[#D4AF37]" /> A. Personal Identifiers & Contact Details
            </h3>
            <p className="text-sm text-gray-600 leading-relaxed">
              When creating an account, booking an optometric consultation, or placing an order, we collect your full
              name, email address, mobile phone number, billing address, doorstep shipping address, and alternate
              contact number.
            </p>
          </div>

          {/* Subsection B */}
          <div className="p-5 rounded-xl border border-gray-200 bg-white shadow-sm space-y-2">
            <h3 className="font-display text-base font-bold text-[#3D0324] flex items-center gap-2 m-0">
              <Eye className="w-4 h-4 text-[#D4AF37]" /> B. Ophthalmic & Prescription Data (Sensitive Health Parameters)
            </h3>
            <p className="text-sm text-gray-600 leading-relaxed">
              To custom-cut prescription lenses to exact optical standards, we collect:
            </p>
            <ul className="text-sm text-gray-600 list-disc pl-5 space-y-1">
              <li>Refractive powers: Spherical (SPH), Cylindrical (CYL), Axis, and Near Addition (ADD) for OD (Right Eye) and OS (Left Eye).</li>
              <li>Pupillary Distance (PD) in millimeters for accurate optical center alignment.</li>
              <li>Doctor prescription slips: Scanned files, photos, or PDF documents issued by certified optometrists or ophthalmologists.</li>
              <li>Clinical notes, optometrist name, clinic registration details, and date of clinical examination.</li>
            </ul>
          </div>

          {/* Subsection C */}
          <div className="p-5 rounded-xl border border-gray-200 bg-white shadow-sm space-y-2">
            <h3 className="font-display text-base font-bold text-[#3D0324] flex items-center gap-2 m-0">
              <Camera className="w-4 h-4 text-[#D4AF37]" /> C. Virtual Try-On (VTO) &amp; Camera Feed (Ephemeral Browser Processing)
            </h3>
            <div className="p-3 rounded-lg bg-emerald-50 border border-emerald-200 text-xs text-emerald-900 leading-relaxed flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div>
                <strong>Zero Camera Video Storage:</strong> Your live webcam or mobile camera feed is processed
                <strong> strictly in real time inside your own device browser</strong> via WebGL/MediaPipe face landmark detection.
                We do <strong>NOT</strong> record, capture, upload, store, sell, or share camera feeds, facial images, or biometric facial geometry on any server.
              </div>
            </div>
            <p className="text-sm text-gray-600 leading-relaxed">
              When using Virtual Try-On or Face Shape AI, facial landmark coordinates and local room-brightness estimates are computed ephemerally in volatile browser memory to align 3D eyewear models and identify general face shapes—see <strong>Section 4 (Virtual Try-On &amp; Camera Access)</strong> below for full details.
            </p>
          </div>

          {/* Subsection D */}
          <div className="p-5 rounded-xl border border-gray-200 bg-white shadow-sm space-y-2">
            <h3 className="font-display text-base font-bold text-[#3D0324] flex items-center gap-2 m-0">
              <Lock className="w-4 h-4 text-[#D4AF37]" /> D. Payment & Financial Data
            </h3>
            <p className="text-sm text-gray-600 leading-relaxed">
              Payments are executed through our PCI-DSS Level 1 certified payment gateway partner (<strong>Razorpay</strong>).
              SecondEye servers <strong>never store or view your full credit/debit card numbers, CVVs, net-banking passwords, or UPI PINs</strong>.
              We only receive tokenized transaction identifiers, payment status, and payment mode (UPI, Card, COD) for accounting reconciliation.
            </p>
          </div>

          {/* Subsection E */}
          <div className="p-5 rounded-xl border border-gray-200 bg-white shadow-sm space-y-2">
            <h3 className="font-display text-base font-bold text-[#3D0324] flex items-center gap-2 m-0">
              <Server className="w-4 h-4 text-[#D4AF37]" /> E. Device, Technical & Usage Data
            </h3>
            <p className="text-sm text-gray-600 leading-relaxed">
              We collect standard technical diagnostic metadata including IP address, operating system, browser type,
              device resolution, session duration, referral sources, and crash logs for platform security and performance optimization.
            </p>
          </div>
        </div>
      </section>

      {/* ── Section 3: How We Use Information ─────────────────────────── */}
      <section id="how-we-use" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
          <span className="font-mono text-sm font-bold text-[#D4AF37]">03</span>
          <h2 className="font-display text-2xl font-bold text-[#3D0324] m-0">
            How We Use Your Information
          </h2>
        </div>
        <p className="text-gray-700 leading-relaxed">
          SecondEye processes your personal and optical data for explicit, legitimate, and lawful business purposes:
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
          <div className="p-4 rounded-xl border border-gray-200 bg-white">
            <h4 className="font-bold text-[#3D0324] mb-1">1. Custom Optical Manufacturing</h4>
            <p className="text-gray-600 text-xs leading-relaxed">
              Directing CNC robotic lens-edgers with your exact spherical, cylindrical, axis, and pupillary measurements for crystal-clear optics.
            </p>
          </div>
          <div className="p-4 rounded-xl border border-gray-200 bg-white">
            <h4 className="font-bold text-[#3D0324] mb-1">2. Doorstep Order Delivery</h4>
            <p className="text-gray-600 text-xs leading-relaxed">
              Sharing delivery addresses and contact numbers with integrated courier networks (Shiprocket, BlueDart, Delhivery) for seamless transit.
            </p>
          </div>
          <div className="p-4 rounded-xl border border-gray-200 bg-white">
            <h4 className="font-bold text-[#3D0324] mb-1">3. Automated Transactional Alerts</h4>
            <p className="text-gray-600 text-xs leading-relaxed">
              Sending real-time order tracking updates, digital GST tax invoices, and optical receipts via WhatsApp Cloud API and verified transactional email.
            </p>
          </div>
          <div className="p-4 rounded-xl border border-gray-200 bg-white">
            <h4 className="font-bold text-[#3D0324] mb-1">4. Long-Term Vision Continuity</h4>
            <p className="text-gray-600 text-xs leading-relaxed">
              Securely storing your prescription history in your password-protected profile to simplify re-ordering and tracking vision changes over time.
            </p>
          </div>
        </div>
      </section>

      {/* ── Section 4: Virtual Try-On & Camera Access ─────────────────── */}
      <section id="vto-camera-access" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
          <span className="font-mono text-sm font-bold text-[#D4AF37]">04</span>
          <h2 className="font-display text-2xl font-bold text-[#3D0324] m-0">
            Virtual Try-On &amp; Camera Access (DPDP Act 2023 Disclosure)
          </h2>
        </div>
        <p className="text-gray-700 leading-relaxed">
          SecondEye’s Virtual Try-On (VTO) and optional Face Shape AI camera tools are built on a strict privacy-by-design architecture aligned with the <strong>Digital Personal Data Protection Act, 2023 (DPDP Act 2023)</strong> and applicable rules:
        </p>

        <div className="space-y-3 text-xs text-gray-700">
          <div className="p-4 rounded-xl border border-gray-200 bg-white space-y-1">
            <strong className="text-[#3D0324] text-sm block">Explicit Opt-In Consent</strong>
            <p className="leading-relaxed">
              Camera access is strictly optional and is never enabled automatically when browsing SecondEye. Your webcam or front camera is activated only when you explicitly choose to open Virtual Try-On (or initiate camera capture in Face Shape AI) and grant permission through your browser prompt. You may browse, preview 3D product models, and purchase eyewear without enabling camera access.
            </p>
          </div>

          <div className="p-4 rounded-xl border border-emerald-200 bg-emerald-50/60 space-y-1">
            <strong className="text-emerald-950 text-sm block">100% On-Device Browser Processing (No Server Upload)</strong>
            <p className="leading-relaxed text-emerald-900">
              All live video rendering, ambient brightness/tint estimation, and MediaPipe facial landmark detection used to position 3D frames run locally inside your device browser in real time. SecondEye does <strong>not</strong> record, capture, upload, store, sell, or share camera feeds, facial images, or biometric facial geometry on its servers. (In Face Shape AI, only the non-identifying face-shape category label—such as “oval” or “square”—is sent to fetch matching frame recommendations.)
            </p>
          </div>

          <div className="p-4 rounded-xl border border-gray-200 bg-white space-y-1">
            <strong className="text-[#3D0324] text-sm block">Automatic Session Cleanup &amp; Consent Withdrawal</strong>
            <p className="leading-relaxed">
              Temporary video streams and volatile tracking buffers are immediately stopped and cleared from browser memory when you close or navigate away from the Virtual Try-On or camera session. You can withdraw consent and revoke camera permission at any time through your browser site settings or device operating system privacy controls.
            </p>
          </div>
        </div>
      </section>

      {/* ── Section 5: Cookies & Similar Technologies ─────────────────── */}
      <section id="cookies" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
          <span className="font-mono text-sm font-bold text-[#D4AF37]">05</span>
          <h2 className="font-display text-2xl font-bold text-[#3D0324] m-0">
            Cookies & Similar Technologies
          </h2>
        </div>
        <p className="text-gray-700 leading-relaxed">
          We utilize essential cookies and secure browser local storage strictly to ensure fundamental web functionality:
        </p>

        <div className="overflow-x-auto rounded-xl border border-gray-200">
          <table className="min-w-full text-xs text-left">
            <thead className="bg-[#F5F2E8] text-[#3D0324] font-bold uppercase tracking-wider border-b border-gray-200">
              <tr>
                <th className="px-4 py-3">Category</th>
                <th className="px-4 py-3">Purpose</th>
                <th className="px-4 py-3">Lifespan</th>
                <th className="px-4 py-3">Essential / Optional</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-gray-700 bg-white">
              <tr>
                <td className="px-4 py-3 font-semibold text-[#3D0324]">Authentication Cookies</td>
                <td className="px-4 py-3">Maintains secure JWT login session state and CSRF defense</td>
                <td className="px-4 py-3">Session / 30 Days</td>
                <td className="px-4 py-3"><span className="badge badge-neutral">Strictly Essential</span></td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-semibold text-[#3D0324]">Shopping Cart State</td>
                <td className="px-4 py-3">Preserves selected frames, lens coatings, and power choices across tabs</td>
                <td className="px-4 py-3">Persistent (Local Storage)</td>
                <td className="px-4 py-3"><span className="badge badge-neutral">Essential</span></td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-semibold text-[#3D0324]">Telemetry & Analytics</td>
                <td className="px-4 py-3">Anonymized page latency, error monitoring, and conversion tracking</td>
                <td className="px-4 py-3">12 Months</td>
                <td className="px-4 py-3"><span className="badge bg-gray-100 text-gray-600">Optional</span></td>
              </tr>
            </tbody>
          </table>
        </div>
        <p className="text-xs text-gray-500">
          You may modify cookie permissions or clear stored browser tokens via your web browser settings at any time.
        </p>
      </section>

      {/* ── Section 6: Third-Party Sharing & Processors ───────────────── */}
      <section id="third-party-sharing" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
          <span className="font-mono text-sm font-bold text-[#D4AF37]">06</span>
          <h2 className="font-display text-2xl font-bold text-[#3D0324] m-0">
            Third-Party Sharing & Data Processors
          </h2>
        </div>
        <p className="text-gray-700 leading-relaxed">
          SecondEye does <strong>NOT sell, lease, or monetize your personal or optical data</strong> to advertising networks.
          Data is disclosed strictly to audited third-party service providers bound by strict confidentiality and data-protection agreements:
        </p>

        <div className="space-y-3">
          <div className="p-4 rounded-xl border border-gray-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="font-bold text-[#3D0324] text-sm">Razorpay Software Private Limited (India)</div>
              <div className="text-xs text-gray-500">Payment Gateway Services & Fraud Mitigation</div>
            </div>
            <span className="text-xs text-gray-600 bg-gray-50 px-3 py-1 rounded-full border border-gray-200">
              PCI-DSS Level 1 Encrypted
            </span>
          </div>

          <div className="p-4 rounded-xl border border-gray-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="font-bold text-[#3D0324] text-sm">Shiprocket / BigFoot Retail Solutions (India)</div>
              <div className="text-xs text-gray-500">Logistics dispatch, shipping labels, and real-time courier tracking</div>
            </div>
            <span className="text-xs text-gray-600 bg-gray-50 px-3 py-1 rounded-full border border-gray-200">
              Pan-India Fulfillment
            </span>
          </div>

          <div className="p-4 rounded-xl border border-gray-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="font-bold text-[#3D0324] text-sm">Google Cloud / Gemini Vision API</div>
              <div className="text-xs text-gray-500">Automated optical character recognition (OCR) of uploaded paper prescription slips</div>
            </div>
            <span className="text-xs text-gray-600 bg-gray-50 px-3 py-1 rounded-full border border-gray-200">
              Zero Model Training Retention
            </span>
          </div>

          <div className="p-4 rounded-xl border border-gray-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="font-bold text-[#3D0324] text-sm">Meta Platforms / WhatsApp Business Cloud API</div>
              <div className="text-xs text-gray-500">Dispatch alerts, digital prescription slips, and interactive customer service</div>
            </div>
            <span className="text-xs text-gray-600 bg-gray-50 px-3 py-1 rounded-full border border-gray-200">
              End-to-End Encrypted Messaging
            </span>
          </div>

          <div className="p-4 rounded-xl border border-gray-200 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div>
              <div className="font-bold text-[#3D0324] text-sm">Resend, Inc.</div>
              <div className="text-xs text-gray-500">Transactional email infrastructure for invoices, order confirmations, and security links</div>
            </div>
            <span className="text-xs text-gray-600 bg-gray-50 px-3 py-1 rounded-full border border-gray-200">
              SOC 2 Compliant
            </span>
          </div>
        </div>
      </section>

      {/* ── Section 7: Children’s Data & DPDP Act 2023 ────────────────── */}
      <section id="children-data" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
          <span className="font-mono text-sm font-bold text-[#D4AF37]">07</span>
          <h2 className="font-display text-2xl font-bold text-[#3D0324] m-0">
            Children’s Data & DPDP Act 2023 Compliance
          </h2>
        </div>
        <p className="text-gray-700 leading-relaxed">
          SecondEye strictly adheres to the provisions of the <strong>Digital Personal Data Protection Act, 2023 (DPDP Act 2023)</strong> regarding minors:
        </p>
        <div className="p-5 rounded-xl border border-amber-200 bg-amber-50/70 text-xs text-amber-900 leading-relaxed space-y-2">
          <p className="font-bold text-amber-950 flex items-center gap-1.5">
            <AlertCircle className="w-4 h-4 text-amber-700" /> Verifiable Parental Consent for Minors:
          </p>
          <p>
            Our web platform is designed for individuals of at least 18 years of age. Pediatric optical eyewear for children
            (under 18) must be purchased directly by a parent or legal guardian. We never undertake tracking or behavioral
            monitoring of children or direct targeted advertising toward children.
          </p>
        </div>
      </section>

      {/* ── Section 8: Data Retention & CERT-In Compliance ───────────── */}
      <section id="retention-cert-in" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
          <span className="font-mono text-sm font-bold text-[#D4AF37]">08</span>
          <h2 className="font-display text-2xl font-bold text-[#3D0324] m-0">
            Data Retention & CERT-In Log Compliance
          </h2>
        </div>
        <p className="text-gray-700 leading-relaxed">
          We retain personal data only for as long as necessary to fulfill the purposes for which it was gathered, including
          medical optometric continuity, warranty fulfillment, and compliance with statutory Indian directives:
        </p>

        <ul className="text-sm text-gray-600 list-disc pl-5 space-y-2">
          <li>
            <strong>CERT-In Directions (Section 70B of IT Act 2000):</strong> System access logs, IP transaction timestamps,
            and authentication records are securely archived for a mandatory minimum statutory period of <strong>180 days</strong>.
          </li>
          <li>
            <strong>GST & Commercial Records:</strong> Tax invoices, accounting journals, and financial payment records are retained
            for <strong>8 statutory financial years</strong> in accordance with the Central Goods and Services Tax Act, 2017.
          </li>
          <li>
            <strong>Prescription History:</strong> Retained for optical health history and re-orders unless the registered customer
            submits a formal right-to-erasure request under the DPDP Act.
          </li>
        </ul>
      </section>

      {/* ── Section 9: Data Security & Cloudflare R2 Storage ──────────── */}
      <section id="security-storage" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
          <span className="font-mono text-sm font-bold text-[#D4AF37]">09</span>
          <h2 className="font-display text-2xl font-bold text-[#3D0324] m-0">
            Data Security & Cloudflare R2 Storage
          </h2>
        </div>
        <p className="text-gray-700 leading-relaxed">
          We implement rigorous technical, administrative, and physical safeguards to prevent unauthorized access,
          loss, or alteration of your optical and personal records:
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-gray-700">
          <div className="p-4 rounded-xl border border-gray-200 bg-[#F5F2E8]/60 space-y-1">
            <span className="font-bold text-[#3D0324] block">Indian Cloud Infrastructure:</span>
            <span>Core PostgreSQL relational databases and authentication vaults reside in certified Indian data centers.</span>
          </div>
          <div className="p-4 rounded-xl border border-gray-200 bg-[#F5F2E8]/60 space-y-1">
            <span className="font-bold text-[#3D0324] block">Cloudflare R2 Object Storage:</span>
            <span>Customer prescription scans and digital tax invoice PDFs are stored with AES-256 server-side encryption at rest.</span>
          </div>
          <div className="p-4 rounded-xl border border-gray-200 bg-[#F5F2E8]/60 space-y-1">
            <span className="font-bold text-[#3D0324] block">End-to-End Transport Security:</span>
            <span>All web traffic and API calls are strictly enforced with TLS 1.3 protocol and HTTPS encryption.</span>
          </div>
          <div className="p-4 rounded-xl border border-gray-200 bg-[#F5F2E8]/60 space-y-1">
            <span className="font-bold text-[#3D0324] block">Strict Role-Based Access Control (RBAC):</span>
            <span>Only verified optical lab edging technicians and authorized customer care specialists have authenticated access to prescription documents.</span>
          </div>
        </div>
      </section>

      {/* ── Section 10: User Rights & Grievance Redressal ──────────────── */}
      <section id="user-rights-grievance" className="scroll-mt-24 space-y-6">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
          <span className="font-mono text-sm font-bold text-[#D4AF37]">10</span>
          <h2 className="font-display text-2xl font-bold text-[#3D0324] m-0">
            User Rights & Grievance Redressal
          </h2>
        </div>
        <p className="text-gray-700 leading-relaxed">
          Under the Digital Personal Data Protection Act, 2023 and Consumer Protection (E-Commerce) Rules, 2020, you enjoy
          the following enforceable rights:
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-gray-700">
          <div className="p-3 rounded-lg border border-gray-200 bg-white">
            <strong>• Right to Access:</strong> Request a summary of personal and optical data processed by us.
          </div>
          <div className="p-3 rounded-lg border border-gray-200 bg-white">
            <strong>• Right to Correction:</strong> Update inaccurate phone numbers, addresses, or optical records.
          </div>
          <div className="p-3 rounded-lg border border-gray-200 bg-white">
            <strong>• Right to Erasure:</strong> Request permanent deletion of non-statutory records from our databases.
          </div>
          <div className="p-3 rounded-lg border border-gray-200 bg-white">
            <strong>• Right to Withdraw Consent:</strong> Revoke camera permissions anytime via browser/device settings or request withdrawal of optional data consents via email.
          </div>
          <div className="p-3 rounded-lg border border-gray-200 bg-white sm:col-span-2">
            <strong>• Right to Grievance Redressal:</strong> Submit grievances regarding data processing directly to our designated Grievance Officer below.
          </div>
        </div>

        {/* Designated Grievance Officer Box */}
        <div className="p-6 rounded-2xl bg-gradient-to-br from-[#3D0324] to-[#2D021A] text-white border border-[#D4AF37]/40 shadow-sm space-y-4">
          <div className="flex items-center gap-2 text-[#D4AF37] font-display text-lg font-bold">
            <ShieldCheck className="w-5 h-5" /> Statutory Grievance Redressal Officer
          </div>
          <p className="text-xs text-white/80 leading-relaxed">
            In compliance with Rule 3(2) of the Information Technology (Intermediary Guidelines and Digital Media Ethics Code)
            Rules, 2021 and Rule 5(9) of the Consumer Protection (E-Commerce) Rules, 2020, our designated Grievance Officer is:
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-white/10 p-4 rounded-xl">
            <div>
              <span className="text-white/60 block">Designation:</span>
              <strong className="text-white text-sm">Grievance Redressal Officer</strong>
              <span className="text-white/80 block mt-1">SecondEye Opticals</span>
            </div>
            <div>
              <span className="text-white/60 block">Physical Postal Address:</span>
              <span className="text-white">Neco Garden, Viman Nagar, Pune, Maharashtra 411014, India</span>
            </div>
            <div>
              <span className="text-white/60 block">Electronic Email:</span>
              <a href="mailto:secondeye.co@gmail.com" className="text-[#D4AF37] font-semibold underline">
                secondeye.co@gmail.com
              </a>
            </div>
            <div>
              <span className="text-white/60 block">Direct Telephonic Contact / WhatsApp:</span>
              <span className="text-white font-semibold">+91 7030654027</span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4 text-xs text-[#D4AF37] pt-2 border-t border-white/10">
            <span>• Statutory Acknowledgment SLA: <strong>Within 48 Hours</strong></span>
            <span>• Statutory Complete Resolution SLA: <strong>Within 30 Days</strong></span>
          </div>
        </div>
      </section>
    </LegalPageLayout>
  );
}
