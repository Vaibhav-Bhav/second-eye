import React from 'react';
import LegalPageLayout, { TocSection } from '../components/legal/LegalPageLayout';
import {
  Truck,
  RotateCcw,
  ShieldCheck,
  CreditCard,
  AlertTriangle,
  Clock,
  CheckCircle2,
  XCircle,
  HelpCircle,
  Box,
} from 'lucide-react';

const sections: TocSection[] = [
  { id: 'general-terms', title: '1. General Terms of Sale & Eligibility', badge: 'General' },
  { id: 'product-representations-3d-vto', title: '2. Product Representations, 3D Models & Virtual Try-On', badge: '3D / VTO' },
  { id: 'shipping-delivery', title: '3. Free Shipping & Delivery Across India', badge: 'Shipping' },
  { id: 'cancellation-policy', title: '4. 24-Hour Cancellation Policy', badge: 'Cancel' },
  { id: 'shipping-returns', title: '5. Returns & Exchanges Timelines', badge: 'Returns' },
  { id: 'exclusions-non-returnable', title: '6. Change-of-Mind Exclusions', badge: 'Exclusions' },
  { id: 'warranty-policy', title: '7. 6-Month Comprehensive Warranty', badge: 'Warranty' },
  { id: 'payments-refund-sla', title: '8. Payments, Invoices & Refund SLAs', badge: 'Refunds' },
  { id: 'governing-law', title: '9. Governing Law & Dispute Resolution', badge: 'Legal' },
  { id: 'grievance-contact', title: '10. Grievance Redressal & Support', badge: 'Contact' },
];

const highlights = [
  {
    icon: <Truck className="w-5 h-5" />,
    label: 'Free Pan-India Shipping',
    sublabel: 'Zero delivery fee across serviceable PINs',
  },
  {
    icon: <Clock className="w-5 h-5" />,
    label: '24-Hour Self-Cancellation',
    sublabel: '100% full refund before custom lens cutting',
  },
  {
    icon: <RotateCcw className="w-5 h-5" />,
    label: '14 to 30 Day Returns',
    sublabel: '30-day adaptation guarantee on progressives',
  },
  {
    icon: <ShieldCheck className="w-5 h-5" />,
    label: '6-Month Warranty',
    sublabel: 'Covers frame & coating manufacturing defects',
  },
];

export default function TermsConditions() {
  return (
    <LegalPageLayout
      title="Terms & Conditions of Sale"
      subtitle="Complete business policies governing purchases, 3D & Virtual Try-On disclaimers, free pan-India shipping, 24-hour self-cancellations, returns, exchanges, and 6-month product warranties at SecondEye."
      documentCategory="Customer Terms of Sale & Warranty"
      lastUpdated="December 5, 2026"
      effectiveDate="October 7, 2026"
      sections={sections}
      highlights={highlights}
    >
      {/* ── Section 1: General Terms ─────────────────────────────────── */}
      <section id="general-terms" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
          <span className="font-mono text-sm font-bold text-[#D4AF37]">01</span>
          <h2 className="font-display text-2xl font-bold text-[#3D0324] m-0">
            General Terms of Sale, Account Registration & Eligibility
          </h2>
        </div>
        <p className="text-gray-700 leading-relaxed">
          These Terms & Conditions of Sale (“<strong>Terms</strong>”) constitute a legally binding agreement between you
          (“<strong>Customer</strong>” or “<strong>You</strong>”) and <strong>SecondEye Opticals</strong> (“<strong>SecondEye</strong>”,
          “<strong>we</strong>”, or “<strong>us</strong>”), governing your access to, browsing of, and purchases from
          our e-commerce store (<code>secondeye.in</code> and <code>secondeye.co</code>) and physical SecondEye optical stores.
        </p>
        <p className="text-gray-700 leading-relaxed">
          By creating an account, browsing our catalog, using our interactive 3D viewer or Virtual Try-On, or placing an order for optical frames, lenses, sunglasses, or accessories,
          you acknowledge and agree that:
        </p>
        <ul className="text-sm text-gray-600 list-disc pl-5 space-y-2">
          <li>You are at least <strong>18 years of age</strong> and legally capable of entering into binding commercial contracts under the Indian Contract Act, 1872. Orders for minors must be transacted by parents or legal guardians.</li>
          <li>All account registration information, phone numbers, delivery addresses, and prescription powers provided by you are current, true, and accurate.</li>
          <li>You consent to receive order updates, shipment tracking links, optical verification requests, and digital GST invoices electronically via SMS, WhatsApp, and email.</li>
        </ul>
      </section>

      {/* ── Section 2: Product Representations, 3D Models & Virtual Try-On Disclaimer ── */}
      <section id="product-representations-3d-vto" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
          <span className="font-mono text-sm font-bold text-[#D4AF37]">02</span>
          <h2 className="font-display text-2xl font-bold text-[#3D0324] m-0">
            Product Representations, 3D Models &amp; Virtual Try-On Disclaimer
          </h2>
        </div>
        <p className="text-gray-700 leading-relaxed">
          SecondEye provides interactive 360° 3D product viewers and real-time Virtual Try-On (VTO) previews to help you explore eyewear styles before ordering. By using these tools, you understand and agree to the following:
        </p>

        <div className="space-y-3 text-xs text-gray-700">
          <div className="p-4 rounded-xl border border-gray-200 bg-white space-y-1">
            <strong className="text-[#3D0324] text-sm flex items-center gap-1.5">
              <Box className="w-4 h-4 text-[#D4AF37] shrink-0" /> Illustrative Purposes Only
            </strong>
            <p className="leading-relaxed">
              All product photographs, interactive 3D models, and Virtual Try-On (VTO) previews displayed on the platform are provided strictly as visual aids for reference and styling guidance.
            </p>
          </div>

          <div className="p-4 rounded-xl border border-gray-200 bg-white space-y-1">
            <strong className="text-[#3D0324] text-sm block">Structural, Shape &amp; Detail Variations</strong>
            <p className="leading-relaxed">
              Interactive 3D models and VTO renders are digital approximations and may not be completely accurate with respect to physical frame structure, 3D geometry, contour, rim or temple arm thickness, nose pads, hinge/rivet hardware details, or exact frame curvature.
            </p>
          </div>

          <div className="p-4 rounded-xl border border-gray-200 bg-white space-y-1">
            <strong className="text-[#3D0324] text-sm block">Color, Transparency &amp; Finish Variations</strong>
            <p className="leading-relaxed">
              Frame colors, translucency/opacity, lens tints, surface gloss or matte finish, and patterned acetates (such as tortoiseshell, marble, or dual-tone frames) shown in 3D viewers or VTO may differ from the delivered physical eyewear due to digital rendering limitations, ambient room lighting, device camera sensor quality, and display/screen color calibration.
            </p>
          </div>

          <div className="p-4 rounded-xl border border-gray-200 bg-white space-y-1">
            <strong className="text-[#3D0324] text-sm block">Fit &amp; Sizing Approximations</strong>
            <p className="leading-relaxed">
              Virtual Try-On sizing, width scaling, and bridge placement are estimates derived from camera perspective and browser-based face-tracking algorithms; actual physical fit, clamping comfort, weight distribution, and proportions on your face may vary.
            </p>
          </div>
        </div>

        <div className="p-4 rounded-xl border border-amber-200 bg-amber-50/70 text-xs text-amber-950 space-y-1.5 leading-relaxed">
          <p className="font-bold text-amber-900 text-sm flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" /> Primary Reference &amp; No Misrepresentation
          </p>
          <p>
            Please refer to the listed physical frame dimensions (<strong>lens width, bridge width, and temple length</strong>), written product specifications, and studio photographs as your primary reference before purchasing. Minor visual differences between 3D/VTO previews and the physical eyewear delivered do <strong>not</strong> constitute a product defect, damage, or false representation.
          </p>
        </div>
      </section>

      {/* ── Section 3: Free Shipping & Delivery ──────────────────────── */}
      <section id="shipping-delivery" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
          <span className="font-mono text-sm font-bold text-[#D4AF37]">03</span>
          <h2 className="font-display text-2xl font-bold text-[#3D0324] m-0">
            Free Shipping & Delivery Across India
          </h2>
        </div>
        <p className="text-gray-700 leading-relaxed">
          We are committed to transparent, reliable, and secure fulfillment for every optical piece:
        </p>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
          <div className="p-4 rounded-xl border border-gray-200 bg-[#F5F2E8]/60 space-y-2">
            <div className="flex items-center gap-2 font-bold text-[#3D0324] text-sm">
              <Truck className="w-4 h-4 text-[#D4AF37]" /> 100% Free Shipping
            </div>
            <p className="text-gray-600 leading-relaxed">
              We provide complimentary zero-cost delivery across all serviceable PIN codes throughout India. No hidden handling fees or convenience surcharges.
            </p>
          </div>

          <div className="p-4 rounded-xl border border-gray-200 bg-[#F5F2E8]/60 space-y-2">
            <div className="flex items-center gap-2 font-bold text-[#3D0324] text-sm">
              <Clock className="w-4 h-4 text-[#D4AF37]" /> Lab Edging: 5–7 Days
            </div>
            <p className="text-gray-600 leading-relaxed">
              Prescription lenses are precision-manufactured, custom-cut via CNC edgers, quality-inspected, and fitted to your chosen frames within <strong>5 to 7 business days</strong>.
            </p>
          </div>

          <div className="p-4 rounded-xl border border-gray-200 bg-[#F5F2E8]/60 space-y-2">
            <div className="flex items-center gap-2 font-bold text-[#3D0324] text-sm">
              <CheckCircle2 className="w-4 h-4 text-[#D4AF37]" /> Delivery: 7–14 Days
            </div>
            <p className="text-gray-600 leading-relaxed">
              Orders are dispatched via premier courier networks (Shiprocket, BlueDart, Delhivery, DTDC) with expected total delivery within <strong>7 to 14 business days</strong> from order placement.
            </p>
          </div>
        </div>

        <p className="text-xs text-gray-500">
          * Remote postal zones (such as Jammu & Kashmir, Northeast territories, and island regions) may require additional courier transit time. Real-time tracking links are provided upon dispatch.
        </p>
      </section>

      {/* ── Section 4: 24-Hour Cancellation Policy ───────────────────── */}
      <section id="cancellation-policy" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
          <span className="font-mono text-sm font-bold text-[#D4AF37]">04</span>
          <h2 className="font-display text-2xl font-bold text-[#3D0324] m-0">
            24-Hour Self-Cancellation Policy
          </h2>
        </div>
        <p className="text-gray-700 leading-relaxed">
          Because prescription eyewear is customized to individual optical parameters and unique pupillary distances,
          we provide an immediate <strong>24-Hour Grace Period</strong> for self-service cancellation:
        </p>

        <div className="p-5 rounded-xl border border-emerald-200 bg-emerald-50/70 text-xs text-emerald-950 space-y-2 leading-relaxed">
          <p className="font-bold text-emerald-900 text-sm flex items-center gap-1.5">
            <CheckCircle2 className="w-4 h-4 text-emerald-700" /> 100% Full Refund Prior to Laboratory Lens Edging:
          </p>
          <p>
            You may cancel any order within <strong>24 hours of placement</strong> directly from your
            <strong> Account Dashboard → Order Detail</strong> page or by pinging our WhatsApp support team.
            If cancelled within this 24-hour window, 100% of the amount paid is instantly refunded to your original payment
            source with zero cancellation charges.
          </p>
        </div>

        <p className="text-xs text-gray-600 leading-relaxed">
          <strong>After 24 Hours:</strong> The order enters the custom optical edging phase where raw ophthalmic blanks
          are irrevocably cut to your specific frame dimensions and optical center height. At this stage, mid-production
          cancellation is not permitted; however, the order remains fully covered under our Returns & Exchanges Policy upon delivery.
        </p>
      </section>

      {/* ── Section 5: Returns & Exchanges Timelines ──────────────────── */}
      <section id="shipping-returns" className="scroll-mt-24 space-y-6">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
          <span className="font-mono text-sm font-bold text-[#D4AF37]">05</span>
          <h2 className="font-display text-2xl font-bold text-[#3D0324] m-0">
            Returns & Exchanges Timelines
          </h2>
        </div>
        <p className="text-gray-700 leading-relaxed">
          We want you to be completely delighted with how you see and look. If you experience visual discomfort or
          styling dissatisfaction, our transparent return and exchange windows apply:
        </p>

        {/* Timelines Table */}
        <div className="overflow-x-auto rounded-xl border border-gray-200">
          <table className="min-w-full text-xs text-left">
            <thead className="bg-[#F5F2E8] text-[#3D0324] font-bold uppercase tracking-wider border-b border-gray-200">
              <tr>
                <th className="px-4 py-3">Product Category</th>
                <th className="px-4 py-3">Return Window</th>
                <th className="px-4 py-3">Exchange / Refund Eligibility</th>
                <th className="px-4 py-3">Condition Required</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100 text-gray-700 bg-white">
              <tr>
                <td className="px-4 py-3 font-semibold text-[#3D0324]">Eyeglasses (Single Vision & Power)</td>
                <td className="px-4 py-3 font-mono font-bold text-emerald-700">14 Calendar Days</td>
                <td className="px-4 py-3">Free power adjustment, frame exchange, or full refund</td>
                <td className="px-4 py-3">Original case, cleaning cloth & undamaged frame</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-semibold text-[#3D0324]">Powered Sunglasses</td>
                <td className="px-4 py-3 font-mono font-bold text-emerald-700">14 Calendar Days</td>
                <td className="px-4 py-3">Power re-check or frame exchange</td>
                <td className="px-4 py-3">No scratches on tinted or polarized lenses</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-semibold text-[#3D0324]">Zero-Power Sunglasses</td>
                <td className="px-4 py-3 font-mono font-bold text-blue-700">7 Calendar Days</td>
                <td className="px-4 py-3">Exchange for any frame or full refund to source</td>
                <td className="px-4 py-3">Unworn with original protective tags intact</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-semibold text-[#3D0324]">Progressive & Bifocal Eyeglasses</td>
                <td className="px-4 py-3 font-mono font-bold text-[#3D0324]">30 Calendar Days</td>
                <td className="px-4 py-3">Adaptation Guarantee: corridor height re-fit or exchange</td>
                <td className="px-4 py-3">Free optician power adjustment consultation included</td>
              </tr>
              <tr>
                <td className="px-4 py-3 font-semibold text-[#3D0324]">Contact Lenses & Care Solutions</td>
                <td className="px-4 py-3 font-mono font-bold text-amber-700">14 Calendar Days</td>
                <td className="px-4 py-3">Replacement or refund for defective/unopened boxes</td>
                <td className="px-4 py-3">Outer box & blister foil seal strictly intact & unopened</td>
              </tr>
            </tbody>
          </table>
        </div>

        <div className="p-4 rounded-xl bg-[#F5F2E8] border border-gray-200 text-xs text-gray-700 space-y-1">
          <p className="font-bold text-[#3D0324]">Complimentary Reverse Pickup:</p>
          <p>
            When a return or exchange request is authorized, our courier partner arranges doorstep collection at no extra cost.
            Please pack the eyewear securely in its original hard protective case and secondary packaging.
          </p>
        </div>

        <div className="p-4 rounded-xl bg-white border border-gray-200 text-xs text-gray-700 space-y-1">
          <p className="font-bold text-[#3D0324]">Note on 3D Viewer &amp; Virtual Try-On Previews:</p>
          <p>
            Slight visual variations in color, finish, translucency, structural detail, or facial fit compared to the interactive 3D viewer or Virtual Try-On preview are expected digital approximations and are handled under our standard return and exchange windows above (and are not treated as defective, damaged, or wrong-item claims).
          </p>
        </div>
      </section>

      {/* ── Section 6: Exclusions & Non-Returnable Items ──────────────── */}
      <section id="exclusions-non-returnable" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
          <span className="font-mono text-sm font-bold text-[#D4AF37]">06</span>
          <h2 className="font-display text-2xl font-bold text-[#3D0324] m-0">
            Change-of-Mind Exclusions & Non-Returnable Items
          </h2>
        </div>
        <p className="text-gray-700 leading-relaxed">
          Due to ophthalmic health safety regulations and contractual manufacturer distribution covenants,
          the following items are strictly non-returnable for change-of-mind reasons:
        </p>

        <div className="space-y-3 text-xs text-gray-700">
          <div className="p-4 rounded-xl border border-red-200 bg-red-50/50 flex items-start gap-3">
            <XCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <strong className="text-red-950 block text-sm">Opened Contact Lenses & Solutions:</strong>
              Any contact lens box with broken outer seals, tampered blister foils, or opened disinfectant solution bottles cannot be accepted for hygiene and ocular infection prevention reasons.
            </div>
          </div>

          <div className="p-4 rounded-xl border border-red-200 bg-red-50/50 flex items-start gap-3">
            <XCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <strong className="text-red-950 block text-sm">Third-Party International Designer Brands:</strong>
              Third-party brands (including Ray-Ban, Idee, Opium, Xite) are final sale for aesthetic change-of-mind. These products remain fully covered under their respective official manufacturer warranties for genuine fabrication defects.
            </div>
          </div>

          <div className="p-4 rounded-xl border border-red-200 bg-red-50/50 flex items-start gap-3">
            <XCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <strong className="text-red-950 block text-sm">Promotional BOGO Single-Item Returns:</strong>
              In Buy-One-Get-One (BOGO) or bundle sales, both items must be returned together. Returning only one item will convert the retained product to full retail price, with the remaining balance adjusted against the refund.
            </div>
          </div>

          <div className="p-4 rounded-xl border border-red-200 bg-red-50/50 flex items-start gap-3">
            <XCircle className="w-5 h-5 text-red-600 shrink-0 mt-0.5" />
            <div>
              <strong className="text-red-950 block text-sm">Custom Laser-Engraved or Altered Eyewear:</strong>
              Frames customized with personalized laser name engraving or altered by non-SecondEye third-party optical workshops.
            </div>
          </div>
        </div>
      </section>

      {/* ── Section 7: 6-Month Comprehensive Warranty ─────────────────── */}
      <section id="warranty-policy" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
          <span className="font-mono text-sm font-bold text-[#D4AF37]">07</span>
          <h2 className="font-display text-2xl font-bold text-[#3D0324] m-0">
            6-Month Comprehensive Warranty Policy
          </h2>
        </div>
        <p className="text-gray-700 leading-relaxed">
          Every SecondEye proprietary frame and lens assembly is engineered to rigorous durability standards and includes
          our official <strong>6-Month Warranty</strong> from the date of initial purchase:
        </p>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
          {/* Covered */}
          <div className="p-5 rounded-xl border border-emerald-200 bg-emerald-50/50 space-y-2">
            <h4 className="font-bold text-emerald-900 text-sm flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600" /> What IS Covered under Warranty:
            </h4>
            <ul className="text-emerald-950 list-disc pl-5 space-y-1.5 leading-relaxed">
              <li>Spontaneous frame solder joint or weld failure under normal wear.</li>
              <li>Spring-hinge mechanism failure or loose barrel assembly.</li>
              <li>Spontaneous acetate delamination, bubbling, or discoloration.</li>
              <li>Anti-reflective (ARC) or scratch-resistant coating peeling/crazing without abrasive contact.</li>
              <li>Nose pad bracket solder breakage.</li>
            </ul>
          </div>

          {/* Excluded */}
          <div className="p-5 rounded-xl border border-rose-200 bg-rose-50/50 space-y-2">
            <h4 className="font-bold text-rose-900 text-sm flex items-center gap-2">
              <XCircle className="w-4 h-4 text-rose-600" /> What IS EXCLUDED from Warranty:
            </h4>
            <ul className="text-rose-950 list-disc pl-5 space-y-1.5 leading-relaxed">
              <li>Accidental physical trauma: Frame sat on, stepped on, or snapped.</li>
              <li>Abrasive scratches caused by cleaning lenses with shirts, tissues, or rough cloths.</li>
              <li>Thermal damage caused by leaving frames in hot car dashboards under direct sun.</li>
              <li>Contact with corrosive solvents, chlorine, perfumes, or aggressive chemicals.</li>
              <li>Normal cosmetic wear-and-tear and pet chewing damage.</li>
            </ul>
          </div>
        </div>

        <p className="text-xs text-gray-600 leading-relaxed">
          <strong>Warranty Resolution:</strong> Upon inspection at our central lab, verified warranty defects will be repaired
          or replaced with an identical frame free of charge. If the original model has been retired, store credit equal to the
          purchase price will be provided.
        </p>
      </section>

      {/* ── Section 8: Payments & Refund SLAs ─────────────────────────── */}
      <section id="payments-refund-sla" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
          <span className="font-mono text-sm font-bold text-[#D4AF37]">08</span>
          <h2 className="font-display text-2xl font-bold text-[#3D0324] m-0">
            Payments, Invoices & Refund SLAs
          </h2>
        </div>
        <p className="text-gray-700 leading-relaxed">
          We offer flexible, secure payment methods and clear timelines for refund disbursements:
        </p>

        <div className="space-y-3 text-xs text-gray-700">
          <div className="p-4 rounded-xl border border-gray-200 bg-white">
            <strong className="text-[#3D0324] text-sm block mb-1">Prepaid Payment Modes:</strong>
            Processed securely via Razorpay: All major UPI apps (Google Pay, PhonePe, Paytm, BHIM), Credit/Debit Cards (Visa, MasterCard, RuPay, Amex), and Net Banking across 50+ Indian banks.
          </div>
          <div className="p-4 rounded-xl border border-gray-200 bg-white">
            <strong className="text-[#3D0324] text-sm block mb-1">Cash on Delivery (COD):</strong>
            Available across eligible Indian postal codes. Please have the exact invoice cash ready for the delivery executive upon arrival.
          </div>
          <div className="p-4 rounded-xl border border-gray-200 bg-white">
            <strong className="text-[#3D0324] text-sm block mb-1">Official GST Tax Invoice:</strong>
            Every shipment contains a printed GST tax invoice showing exact CGST, SGST, and IGST breakdowns in compliance with the Central Goods and Services Tax Act, 2017. Digital PDF copies remain accessible in your account profile.
          </div>
        </div>

        {/* Refund SLA Box */}
        <div className="p-5 rounded-xl border border-blue-200 bg-blue-50/60 text-xs text-blue-950 space-y-2 leading-relaxed">
          <h4 className="font-bold text-blue-900 text-sm flex items-center gap-1.5">
            <CreditCard className="w-4 h-4 text-blue-700" /> Refund Processing SLA (7–10 Business Days):
          </h4>
          <p>
            Once an authorized returned item reaches our central optical lab and passes physical quality inspection
            (typically 1–2 business days from delivery), the refund is triggered within <strong>24 to 48 hours</strong>.
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li><strong>Prepaid UPI/Card Orders:</strong> Credited back to the original funding account within <strong>7 to 10 business days</strong> depending on your issuing bank.</li>
            <li><strong>Cash on Delivery (COD) Orders:</strong> Refunded directly to your verified bank account via secure NEFT/IMPS transfer within 7 business days following submission of bank details.</li>
          </ul>
        </div>
      </section>

      {/* ── Section 9: Governing Law & Jurisdiction ──────────────────── */}
      <section id="governing-law" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
          <span className="font-mono text-sm font-bold text-[#D4AF37]">09</span>
          <h2 className="font-display text-2xl font-bold text-[#3D0324] m-0">
            Governing Law & Dispute Resolution
          </h2>
        </div>
        <p className="text-gray-700 leading-relaxed">
          These Terms and all transactions executed through SecondEye shall be governed by and interpreted in accordance
          with the laws of the Republic of India.
        </p>
        <p className="text-gray-700 leading-relaxed">
          In the event of any legal dispute, controversy, or claim arising out of or related to an order, product purchase,
          or these Terms, the parties shall first make good-faith efforts to amicably resolve the issue within thirty (30) days
          via our Grievance Officer. If unresolved, all legal proceedings shall be subject to the exclusive jurisdiction
          of the competent courts situated in <strong>Pune, Maharashtra, India</strong>.
        </p>
      </section>

      {/* ── Section 10: Grievance Redressal & Support ─────────────────── */}
      <section id="grievance-contact" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
          <span className="font-mono text-sm font-bold text-[#D4AF37]">10</span>
          <h2 className="font-display text-2xl font-bold text-[#3D0324] m-0">
            Grievance Redressal & Customer Support
          </h2>
        </div>
        <p className="text-gray-700 leading-relaxed">
          Under the Consumer Protection (E-Commerce) Rules, 2020, we maintain a dedicated customer grievance redressal desk:
        </p>

        <div className="p-6 rounded-2xl bg-gradient-to-br from-[#3D0324] to-[#2D021A] text-white border border-[#D4AF37]/40 shadow-sm space-y-4">
          <div className="flex items-center gap-2 text-[#D4AF37] font-display text-lg font-bold">
            <ShieldCheck className="w-5 h-5" /> Consumer Grievance Officer
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-white/10 p-4 rounded-xl">
            <div>
              <span className="text-white/60 block">Designation:</span>
              <strong className="text-white text-sm">Grievance Redressal Officer</strong>
              <span className="text-white/80 block mt-1">SecondEye Opticals</span>
            </div>
            <div>
              <span className="text-white/60 block">Physical Store & Headquarters:</span>
              <span className="text-white">Neco Garden, Viman Nagar, Pune, Maharashtra 411014</span>
            </div>
            <div>
              <span className="text-white/60 block">Direct Email:</span>
              <a href="mailto:secondeye.co@gmail.com" className="text-[#D4AF37] font-semibold underline">
                secondeye.co@gmail.com
              </a>
            </div>
            <div>
              <span className="text-white/60 block">Direct Telephonic / WhatsApp:</span>
              <span className="text-white font-semibold">+91 7030654027</span>
            </div>
          </div>
          <div className="text-xs text-[#D4AF37]">
            • All formal grievances acknowledged within 48 hours and resolved within 30 days under statutory consumer guidelines.
          </div>
        </div>
      </section>
    </LegalPageLayout>
  );
}
