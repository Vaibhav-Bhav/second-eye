import React, { useState, useEffect } from 'react';
import { Link, useLocation } from 'react-router';
import {
  Printer,
  ShieldCheck,
  FileText,
  AlertTriangle,
  ArrowUp,
  MapPin,
  Mail,
  Phone,
  Clock,
  ExternalLink,
  ChevronRight,
  Scale,
} from 'lucide-react';

export interface TocSection {
  id: string;
  title: string;
  badge?: string;
}

interface HighlightPill {
  icon: React.ReactNode;
  label: string;
  sublabel: string;
}

interface LegalPageLayoutProps {
  title: string;
  subtitle: string;
  documentCategory: string;
  lastUpdated: string;
  effectiveDate: string;
  sections: TocSection[];
  highlights?: HighlightPill[];
  children: React.ReactNode;
}

export default function LegalPageLayout({
  title,
  subtitle,
  documentCategory,
  lastUpdated,
  effectiveDate,
  sections,
  highlights = [],
  children,
}: LegalPageLayoutProps) {
  const [activeSection, setActiveSection] = useState<string>(sections[0]?.id || '');
  const [showBackToTop, setShowBackToTop] = useState(false);
  const location = useLocation();

  // Scrollspy to update active TOC section
  useEffect(() => {
    const handleScroll = () => {
      setShowBackToTop(window.scrollY > 400);

      const sectionElements = sections.map((s) => ({
        id: s.id,
        el: document.getElementById(s.id),
      }));

      const scrollPosition = window.scrollY + 180;

      for (let i = sectionElements.length - 1; i >= 0; i--) {
        const item = sectionElements[i];
        if (item.el && item.el.offsetTop <= scrollPosition) {
          setActiveSection(item.id);
          break;
        }
      }
    };

    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, [sections]);

  // Handle hash scrolling on page load
  useEffect(() => {
    if (location.hash) {
      const id = location.hash.replace('#', '');
      const el = document.getElementById(id);
      if (el) {
        setTimeout(() => {
          el.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }, 100);
      }
    } else {
      window.scrollTo(0, 0);
    }
  }, [location.pathname, location.hash]);

  const scrollToSection = (id: string) => {
    const element = document.getElementById(id);
    if (element) {
      const offset = 90;
      const elementPosition = element.getBoundingClientRect().top + window.scrollY;
      window.scrollTo({
        top: elementPosition - offset,
        behavior: 'smooth',
      });
      setActiveSection(id);
    }
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const navLinks = [
    { label: 'Privacy Policy', path: '/privacy-policy', icon: <ShieldCheck className="w-4 h-4" /> },
    { label: 'Terms & Conditions', path: '/terms-conditions', icon: <FileText className="w-4 h-4" /> },
    { label: 'Legal Disclaimer', path: '/disclaimer', icon: <AlertTriangle className="w-4 h-4" /> },
  ];

  return (
    <div className="min-h-screen bg-[#F5F2E8]/60 text-[#3A4A52]">
      {/* ── Document Hero Header ────────────────────────────────────── */}
      <section className="relative overflow-hidden bg-gradient-to-b from-[#3D0324] to-[#2D021A] text-white pt-12 pb-16 lg:pb-20 border-b border-[#D4AF37]/20">
        {/* Subtle decorative background pattern */}
        <div className="absolute inset-0 opacity-5 pointer-events-none bg-[radial-gradient(#D4AF37_1px,transparent_1px)] [background-size:24px_24px]" />

        <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          {/* Top Legal Navigation Switcher */}
          <div className="flex flex-wrap items-center justify-between gap-4 mb-8 border-b border-white/10 pb-4">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs uppercase tracking-widest text-[#D4AF37] font-semibold flex items-center gap-1.5 mr-2">
                <Scale className="w-3.5 h-3.5" /> SecondEye Legal Hub:
              </span>
              {navLinks.map((link) => {
                const isActive = location.pathname === link.path;
                return (
                  <Link
                    key={link.path}
                    to={link.path}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs font-medium transition-all ${
                      isActive
                        ? 'bg-[#D4AF37] text-[#2D021A] font-semibold shadow-sm'
                        : 'bg-white/10 text-white/80 hover:bg-white/20 hover:text-white'
                    }`}
                  >
                    {link.icon}
                    {link.label}
                  </Link>
                );
              })}
            </div>

            <button
              onClick={() => window.print()}
              className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-white/10 hover:bg-white/20 text-white transition-colors border border-white/20"
              title="Print document or save as PDF"
            >
              <Printer className="w-3.5 h-3.5 text-[#D4AF37]" />
              Print / Save PDF
            </button>
          </div>

          {/* Title Area */}
          <div className="max-w-3xl">
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full text-xs font-semibold tracking-wider uppercase bg-[#D4AF37]/20 text-[#D4AF37] border border-[#D4AF37]/40 mb-4">
              {documentCategory}
            </div>
            <h1 className="font-display text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-white mb-4">
              {title}
            </h1>
            <p className="text-base sm:text-lg text-white/80 leading-relaxed font-light">
              {subtitle}
            </p>

            {/* Metadata Pills */}
            <div className="flex flex-wrap items-center gap-4 sm:gap-6 mt-6 text-xs text-white/70">
              <div className="flex items-center gap-1.5">
                <Clock className="w-4 h-4 text-[#D4AF37]" />
                <span>Last Updated: <strong className="text-white font-medium">{lastUpdated}</strong></span>
              </div>
              <div className="flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4 text-[#D4AF37]" />
                <span>Effective Date: <strong className="text-white font-medium">{effectiveDate}</strong></span>
              </div>
              <div className="flex items-center gap-1.5">
                <MapPin className="w-4 h-4 text-[#D4AF37]" />
                <span>Jurisdiction: <strong className="text-white font-medium">Pune, Maharashtra, India</strong></span>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* ── Key Highlights Strip ────────────────────────────────────── */}
      {highlights.length > 0 && (
        <section className="bg-white border-b border-gray-200/80 shadow-sm">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-5">
            <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
              {highlights.map((h, i) => (
                <div
                  key={i}
                  className="flex items-center gap-3 p-3 rounded-lg bg-[#F5F2E8]/40 border border-gray-200/60"
                >
                  <div className="w-10 h-10 rounded-full bg-[#3D0324]/10 text-[#3D0324] flex items-center justify-center shrink-0">
                    {h.icon}
                  </div>
                  <div>
                    <div className="text-xs font-bold text-[#3D0324] leading-tight">{h.label}</div>
                    <div className="text-[11px] text-gray-500 leading-tight mt-0.5">{h.sublabel}</div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* ── Main Two-Column Content Layout ─────────────────────────── */}
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12">
          {/* Left Column: Sticky Table of Contents (Desktop) */}
          <aside className="hidden lg:block lg:col-span-4 xl:col-span-3">
            <div className="sticky top-24 space-y-6">
              <div className="bg-white rounded-xl border border-gray-200 p-5 shadow-sm">
                <div className="flex items-center justify-between border-b border-gray-100 pb-3 mb-3">
                  <h2 className="font-display text-sm font-bold uppercase tracking-wider text-[#3D0324]">
                    Table of Contents
                  </h2>
                  <span className="text-[11px] font-medium text-gray-400">
                    {sections.length} Sections
                  </span>
                </div>

                <nav className="space-y-1 max-h-[calc(100vh-280px)] overflow-y-auto pr-1 text-sm custom-scrollbar">
                  {sections.map((section, idx) => {
                    const isActive = activeSection === section.id;
                    return (
                      <button
                        key={section.id}
                        type="button"
                        onClick={() => scrollToSection(section.id)}
                        className={`w-full text-left flex items-start gap-2.5 px-3 py-2 rounded-lg text-xs transition-all ${
                          isActive
                            ? 'bg-[#3D0324] text-white font-semibold shadow-sm'
                            : 'text-gray-600 hover:bg-[#F5F2E8] hover:text-[#3D0324]'
                        }`}
                      >
                        <span
                          className={`inline-block font-mono text-[11px] shrink-0 mt-0.5 ${
                            isActive ? 'text-[#D4AF37]' : 'text-gray-400'
                          }`}
                        >
                          {String(idx + 1).padStart(2, '0')}.
                        </span>
                        <span className="flex-1 leading-snug">{section.title}</span>
                        {section.badge && (
                          <span
                            className={`text-[9px] px-1.5 py-0.5 rounded font-mono uppercase shrink-0 ${
                              isActive ? 'bg-[#D4AF37] text-[#2D021A]' : 'bg-gray-100 text-gray-600'
                            }`}
                          >
                            {section.badge}
                          </span>
                        )}
                      </button>
                    );
                  })}
                </nav>
              </div>

              {/* Quick Grievance Officer Card */}
              <div className="bg-gradient-to-br from-[#3D0324] to-[#2D021A] text-white rounded-xl p-5 shadow-sm border border-[#D4AF37]/30">
                <div className="flex items-center gap-2 mb-2 text-[#D4AF37] text-xs font-bold uppercase tracking-wider">
                  <ShieldCheck className="w-4 h-4" /> Grievance Redressal
                </div>
                <p className="text-xs text-white/80 leading-relaxed mb-4">
                  Complaints acknowledged within <strong>48 hours</strong> and resolved within <strong>30 days</strong>.
                </p>
                <div className="space-y-2 text-xs">
                  <a
                    href="mailto:secondeye.co@gmail.com"
                    className="flex items-center gap-2 text-white/90 hover:text-[#D4AF37] transition-colors"
                  >
                    <Mail className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                    <span>secondeye.co@gmail.com</span>
                  </a>
                  <a
                    href="tel:+917030654027"
                    className="flex items-center gap-2 text-white/90 hover:text-[#D4AF37] transition-colors"
                  >
                    <Phone className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
                    <span>+91 7030654027</span>
                  </a>
                </div>
              </div>
            </div>
          </aside>

          {/* Right Column: Policy Document Text */}
          <main className="lg:col-span-8 xl:col-span-9 bg-white rounded-2xl border border-gray-200/90 shadow-sm p-6 sm:p-8 lg:p-12">
            {/* Mobile TOC Quick Selector */}
            <div className="lg:hidden mb-8 p-4 rounded-xl bg-[#F5F2E8] border border-gray-200">
              <label
                htmlFor="mobile-toc"
                className="block text-xs font-bold uppercase tracking-wider text-[#3D0324] mb-2"
              >
                Jump to Policy Section:
              </label>
              <select
                id="mobile-toc"
                value={activeSection}
                onChange={(e) => scrollToSection(e.target.value)}
                className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm text-[#3A4A52] focus:border-[#3D0324] focus:outline-none"
              >
                {sections.map((s, idx) => (
                  <option key={s.id} value={s.id}>
                    {idx + 1}. {s.title}
                  </option>
                ))}
              </select>
            </div>

            {/* Document Content */}
            <div className="prose prose-slate max-w-none space-y-12">
              {children}
            </div>

            {/* Statutory Corporate Details Footer */}
            <div className="mt-16 pt-8 border-t border-gray-200/80">
              <div className="bg-[#F5F2E8]/70 rounded-xl p-6 border border-gray-200">
                <h3 className="font-display text-base font-bold text-[#3D0324] mb-2 flex items-center gap-2">
                  <ShieldCheck className="w-5 h-5 text-[#3D0324]" /> Official Corporate & Store Entity Details
                </h3>
                <p className="text-xs text-gray-600 leading-relaxed mb-4">
                  This legal instrument is published in accordance with the provisions of Rule 3(1) of the Information
                  Technology (Intermediary Guidelines and Digital Media Ethics Code) Rules, 2021 and the Consumer
                  Protection (E-Commerce) Rules, 2020.
                </p>
                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-4 text-xs">
                  <div>
                    <span className="font-semibold text-gray-700 block">Registered Business Entity:</span>
                    <span className="text-gray-600">SecondEye Opticals</span>
                  </div>
                  <div>
                    <span className="font-semibold text-gray-700 block">Operational Headquarters:</span>
                    <span className="text-gray-600">Neco Garden, Viman Nagar, Pune, Maharashtra 411014</span>
                  </div>
                  <div>
                    <span className="font-semibold text-gray-700 block">Official Support & Legal Desk:</span>
                    <span className="text-gray-600">secondeye.co@gmail.com | +91 7030654027</span>
                  </div>
                </div>
              </div>
            </div>
          </main>
        </div>
      </div>

      {/* Floating Back to Top Button */}
      {showBackToTop && (
        <button
          onClick={scrollToTop}
          className="fixed bottom-6 right-6 z-40 p-3 rounded-full bg-[#3D0324] text-white shadow-lg hover:bg-[#2D021A] transition-all hover:scale-105 border border-[#D4AF37]/50"
          title="Back to Top"
        >
          <ArrowUp className="w-5 h-5 text-[#D4AF37]" />
        </button>
      )}
    </div>
  );
}
