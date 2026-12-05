import React from 'react';
import LegalPageLayout, { TocSection } from '../components/legal/LegalPageLayout';
import {
  AlertTriangle,
  Eye,
  Camera,
  Palette,
  FileCheck,
  Scale,
  ShieldAlert,
  HelpCircle,
  CheckCircle2,
} from 'lucide-react';

const sections: TocSection[] = [
  { id: 'medical-disclaimer', title: '1. Medical & Ophthalmic Disclaimer (Not Medical Advice)', badge: 'Medical' },
  { id: 'vto-disclaimer', title: '2. 3D Product Viewer, Virtual Try-On & Face Shape AI', badge: '3D / VTO' },
  { id: 'display-accuracy', title: '3. Product Colour, Finish & Display Accuracy', badge: 'Display' },
  { id: 'prescription-warranty', title: '4. Customer Prescription Accuracy & Warranty', badge: 'Rx' },
  { id: 'intellectual-property', title: '5. Intellectual Property & Third-Party Trademarks', badge: 'IP' },
  { id: 'limitation-liability', title: '6. Limitation of Liability & Remedy Cap', badge: 'Liability' },
  { id: 'contact-inquiries', title: '7. Official Contacts & Inquiries', badge: 'Contact' },
];

const highlights = [
  {
    icon: <Eye className="w-5 h-5" />,
    label: 'Optometric Screening Only',
    sublabel: 'Not a substitute for clinical diagnosis',
  },
  {
    icon: <Camera className="w-5 h-5" />,
    label: '3D VTO Visual Simulation',
    sublabel: 'Aesthetic preview; physical fit may vary',
  },
  {
    icon: <FileCheck className="w-5 h-5" />,
    label: '12-Month Prescription Rule',
    sublabel: 'Customer warrants powers are current',
  },
  {
    icon: <Scale className="w-5 h-5" />,
    label: 'Liability Remedy Capped',
    sublabel: 'Limited to purchase value paid',
  },
];

export default function Disclaimer() {
  return (
    <LegalPageLayout
      title="Legal & Medical Disclaimer"
      subtitle="Important statutory disclosures regarding clinical ophthalmic limitations, computerized screening tests, 3D Virtual Try-On visual simulations, and customer prescription warranties."
      documentCategory="Statutory Disclosures & Disclaimers"
      lastUpdated="December 5, 2026"
      effectiveDate="October 7, 2026"
      sections={sections}
      highlights={highlights}
    >
      {/* ── Section 1: Medical & Ophthalmic Disclaimer ────────────────── */}
      <section id="medical-disclaimer" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
          <span className="font-mono text-sm font-bold text-[#D4AF37]">01</span>
          <h2 className="font-display text-2xl font-bold text-[#3D0324] m-0">
            Medical & Ophthalmic Disclaimer (Not Medical Advice)
          </h2>
        </div>

        <div className="p-5 rounded-xl border border-red-200 bg-red-50/70 text-xs text-red-950 leading-relaxed space-y-2">
          <p className="font-bold text-red-900 text-sm flex items-center gap-2">
            <ShieldAlert className="w-5 h-5 text-red-700 shrink-0" /> Important Health Warning:
          </p>
          <p>
            THE INFORMATION, DIGITAL TOOLS, PRESCRIPTION POWER CALCULATORS, PUPILLARY DISTANCE (PD) MEASUREMENT TOOLS,
            AND COMPUTERIZED VISION SCREENINGS PROVIDED ON THIS PLATFORM OR CONDUCTED AT SECONDEYE RETAIL STORES ARE
            INTENDED STRICTLY FOR GENERAL REFRACTIVE SCREENING AND INFORMATIONAL PURPOSES. THEY DO NOT CONSTITUTE A MEDICAL
            OR CLINICAL OPHTHALMIC EXAMINATION.
          </p>
        </div>

        <p className="text-gray-700 leading-relaxed">
          While SecondEye employs certified optometrists for refractive vision checkups, computerized auto-refractor tests
          measure refractive error (myopia, hyperopia, astigmatism, presbyopia) only. They do <strong>NOT</strong> evaluate,
          diagnose, treat, or detect internal ocular health pathologies, including but not limited to:
        </p>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs text-gray-700">
          <div className="p-3 rounded-lg border border-gray-200 bg-[#F5F2E8]/40">
            • Glaucoma (Intraocular Pressure changes)
          </div>
          <div className="p-3 rounded-lg border border-gray-200 bg-[#F5F2E8]/40">
            • Diabetic Retinopathy or Retinal Tears
          </div>
          <div className="p-3 rounded-lg border border-gray-200 bg-[#F5F2E8]/40">
            • Cataracts or Corneal Dystrophy
          </div>
          <div className="p-3 rounded-lg border border-gray-200 bg-[#F5F2E8]/40">
            • Age-Related Macular Degeneration (AMD)
          </div>
        </div>

        <p className="text-sm text-gray-700 leading-relaxed">
          If you experience persistent eye pain, acute sudden loss of vision, flashes of light, floating spots, or severe
          ocular inflammation, you must immediately seek direct consultation with a licensed ophthalmologist or an emergency
          medical healthcare facility.
        </p>
      </section>

      {/* ── Section 2: 3D Product Viewer, Virtual Try-On & Face Shape AI ─── */}
      <section id="vto-disclaimer" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
          <span className="font-mono text-sm font-bold text-[#D4AF37]">02</span>
          <h2 className="font-display text-2xl font-bold text-[#3D0324] m-0">
            3D Product Viewer, Virtual Try-On (VTO) &amp; Face Shape AI Disclaimers
          </h2>
        </div>
        <p className="text-gray-700 leading-relaxed">
          SecondEye features an interactive 360° 3D Product Viewer, real-time Virtual Try-On (VTO), and automated Face Shape AI powered by client-side browser rendering and landmark tracking. Please note:
        </p>

        <div className="space-y-3 text-xs text-gray-700">
          <div className="p-4 rounded-xl border border-gray-200 bg-white">
            <strong className="text-[#3D0324] text-sm block mb-1">Illustrative Visual Simulations Only:</strong>
            All product photographs, interactive 3D models, and Virtual Try-On renders are digital approximations provided solely as visual styling aids. They may not precisely replicate physical frame geometry, contour, rim or temple arm thickness, nose pads, hinge/rivet hardware, or exact curvature.
          </div>
          <div className="p-4 rounded-xl border border-gray-200 bg-white">
            <strong className="text-[#3D0324] text-sm block mb-1">Fit &amp; Sizing Approximations:</strong>
            Virtual Try-On sizing and placement are estimates based on camera perspective and face-tracking algorithms. They cannot measure ergonomic factors such as temple arm clamping pressure, bridge arch fit, nose-pad weight distribution, or slippage.
          </div>
          <div className="p-4 rounded-xl border border-gray-200 bg-white">
            <strong className="text-[#3D0324] text-sm block mb-1">Primary Reference &amp; Standard Return Rules:</strong>
            Please rely on listed physical frame dimensions (lens width, bridge width, temple length), written specifications, and studio photographs as your primary reference. Minor visual differences between 3D/VTO previews and delivered eyewear do not constitute a product defect or misrepresentation and remain governed by our standard return and exchange policy.
          </div>
          <div className="p-4 rounded-xl border border-gray-200 bg-white">
            <strong className="text-[#3D0324] text-sm block mb-1">Complimentary In-Store Adjustment:</strong>
            To achieve ideal physical fit, customers are warmly encouraged to visit our SecondEye retail stores in Pune for complimentary ultrasonic cleaning, temple ear-curve bending, and precision nose pad alignment by our dispensing opticians.
          </div>
        </div>
      </section>

      {/* ── Section 3: Product Colour, Finish & Display Accuracy ──────── */}
      <section id="display-accuracy" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
          <span className="font-mono text-sm font-bold text-[#D4AF37]">03</span>
          <h2 className="font-display text-2xl font-bold text-[#3D0324] m-0">
            Product Colour, Finish & Display Accuracy
          </h2>
        </div>
        <p className="text-gray-700 leading-relaxed">
          We take extraordinary care in capturing our eyewear in professional optical studio setups under standardized
          5500K daylight lighting and tuning our 3D previews. However:
        </p>

        <ul className="text-sm text-gray-600 list-disc pl-5 space-y-2">
          <li>
            <strong>Display, Camera &amp; Lighting Variations:</strong> Different screen technologies (OLED, Super AMOLED, IPS-LCD,
            Retina), color profiles (sRGB, DCI-P3), ambient room lighting, device webcam quality, and night-shift / blue-light filter apps
            can cause frame hues, translucency, and surface gloss or matte finish in photos, 3D viewers, or VTO to look warmer, cooler, or more saturated than in person.
          </li>
          <li>
            <strong>Natural Acetate & Horn Textures:</strong> Premium cellulose acetate frames (including tortoiseshell,
            havana, marble, and crystal fades) are hand-cut from large sheet cured blocks. Consequently, unique pattern swirls,
            translucency variations, and grain distributions are intrinsic artistic characteristics of handcrafted eyewear.
          </li>
          <li>
            <strong>Sun Lens Tint Depth:</strong> Gradient and polarized lens tints may look slightly lighter or darker depending
            on direct sunlight angle versus ambient indoor lighting.
          </li>
        </ul>
      </section>

      {/* ── Section 4: Customer Prescription Accuracy & Warranty ──────── */}
      <section id="prescription-warranty" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
          <span className="font-mono text-sm font-bold text-[#D4AF37]">04</span>
          <h2 className="font-display text-2xl font-bold text-[#3D0324] m-0">
            Customer Prescription Accuracy & Warranty
          </h2>
        </div>
        <p className="text-gray-700 leading-relaxed">
          Prescription corrective lenses are bespoke medical devices fabricated to exact optical specifications:
        </p>

        <div className="p-5 rounded-xl border border-amber-200 bg-amber-50/70 text-xs text-amber-950 space-y-2 leading-relaxed">
          <p className="font-bold text-amber-900 text-sm flex items-center gap-2">
            <AlertTriangle className="w-4 h-4 text-amber-700 shrink-0" /> Customer Certification of Prescription Validity:
          </p>
          <p>
            By submitting prescription values (whether typed manually or via document photograph upload), the customer
            legally certifies that:
          </p>
          <ul className="list-disc pl-5 space-y-1">
            <li>The prescription was examined and issued by a certified optometrist or licensed ophthalmologist.</li>
            <li>The clinical examination took place within the preceding <strong>12 months</strong> (or 6 months for contact lenses).</li>
            <li>The values entered (including plus/minus mathematical signs and axis degrees) reflect the clinical slip without alterations.</li>
          </ul>
        </div>

        <p className="text-xs text-gray-600 leading-relaxed">
          SecondEye guarantees that lenses are fabricated within strict ANSI Z80.1 and ISO 21987 optometric laboratory tolerances
          relative to the values provided by the customer. SecondEye expressly disclaims any liability for visual discomfort,
          eye strain, headaches, or blurred vision resulting from customer-provided erroneous, transposed, or outdated prescription values.
        </p>
      </section>

      {/* ── Section 5: Intellectual Property & Third-Party Trademarks ─── */}
      <section id="intellectual-property" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
          <span className="font-mono text-sm font-bold text-[#D4AF37]">05</span>
          <h2 className="font-display text-2xl font-bold text-[#3D0324] m-0">
            Intellectual Property & Third-Party Trademarks
          </h2>
        </div>
        <p className="text-gray-700 leading-relaxed">
          The SecondEye trademark, brand logo, website typography, custom user interface graphics, proprietary frame
          model identifiers, 3D assets, and digital algorithms are the exclusive intellectual property of SecondEye Opticals.
        </p>
        <p className="text-gray-700 leading-relaxed">
          All third-party brand names, designer logos, and trademarks referenced on this platform—including but not limited to
          <strong> Ray-Ban, Idee, Opium, Xite, Essilor, Carl Zeiss</strong>—are the exclusive intellectual property of their
          respective corporate owners.
        </p>
        <p className="text-xs text-gray-500 leading-relaxed">
          Any reference to third-party trademarks on <code>secondeye.in</code> is strictly for the descriptive identification of genuine
          merchandise sourced through authorized Indian distributor channels and does not imply sponsorship, endorsement, or corporate affiliation.
        </p>
      </section>

      {/* ── Section 6: Limitation of Liability ────────────────────────── */}
      <section id="limitation-liability" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
          <span className="font-mono text-sm font-bold text-[#D4AF37]">06</span>
          <h2 className="font-display text-2xl font-bold text-[#3D0324] m-0">
            Limitation of Liability & Maximum Remedy
          </h2>
        </div>
        <p className="text-gray-700 leading-relaxed">
          To the maximum extent permitted under applicable laws of India:
        </p>

        <div className="p-5 rounded-xl border border-gray-200 bg-[#F5F2E8]/60 text-xs text-gray-700 space-y-2 leading-relaxed">
          <p>
            1. Under no circumstances shall SecondEye, its founders, directors, employees, or supply partners be liable
            for any indirect, incidental, punitive, special, or consequential damages resulting from website downtime,
            reliance on online health content, or courier delivery delays.
          </p>
          <p>
            2. <strong>Financial Remedy Cap:</strong> In all circumstances, SecondEye’s aggregate total liability for any
            and all claims, disputes, or causes of action arising out of your purchase of products or use of this platform
            shall be strictly capped at the <strong>total monetary purchase price actually paid by the customer for the specific product</strong> giving
            rise to the claim.
          </p>
        </div>
      </section>

      {/* ── Section 7: Official Contacts & Inquiries ──────────────────── */}
      <section id="contact-inquiries" className="scroll-mt-24 space-y-4">
        <div className="flex items-center gap-2 border-b border-gray-100 pb-2">
          <span className="font-mono text-sm font-bold text-[#D4AF37]">07</span>
          <h2 className="font-display text-2xl font-bold text-[#3D0324] m-0">
            Official Inquiries & Legal Notice Address
          </h2>
        </div>
        <p className="text-gray-700 leading-relaxed">
          If you have questions regarding these statutory disclaimers or require verification of prescription parameters,
          please communicate directly with our team:
        </p>

        <div className="p-6 rounded-2xl bg-gradient-to-br from-[#3D0324] to-[#2D021A] text-white border border-[#D4AF37]/40 shadow-sm space-y-4">
          <div className="flex items-center gap-2 text-[#D4AF37] font-display text-lg font-bold">
            <Scale className="w-5 h-5" /> SecondEye Legal & Optometric Desk
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs bg-white/10 p-4 rounded-xl">
            <div>
              <span className="text-white/60 block">Operating Entity:</span>
              <strong className="text-white text-sm">SecondEye Opticals</strong>
              <span className="text-white/80 block mt-1">Neco Garden, Viman Nagar, Pune, Maharashtra 411014</span>
            </div>
            <div>
              <span className="text-white/60 block">Official Email:</span>
              <a href="mailto:secondeye.co@gmail.com" className="text-[#D4AF37] font-semibold underline">
                secondeye.co@gmail.com
              </a>
              <span className="text-white/80 block mt-1">Phone / WhatsApp: +91 7030654027</span>
            </div>
          </div>
        </div>
      </section>
    </LegalPageLayout>
  );
}
