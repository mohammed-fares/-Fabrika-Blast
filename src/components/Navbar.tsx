import { useState } from 'react';
import { Globe, Menu, X } from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { pickText, UI_COPY } from '../data/i18n';

interface NavbarProps {
  onSelectBooking: () => void;
}

export function Navbar({ onSelectBooking }: NavbarProps) {
  const { siteConfig, language, setLanguage } = usePlatform();
  const [mobileOpen, setMobileOpen] = useState(false);
  const t = UI_COPY[language];

  const brandLabel = pickText(language, siteConfig.brandName, siteConfig.brandNameEn);

  return (
    <header className="sticky top-0 z-40 bg-[#0E1014]/95 backdrop-blur-md border-b border-white/10">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-6">
        {/* Zone 1: Single text element wordmark */}
        <a
          href="#top"
          className="text-xl font-bold tracking-tight text-[#F5B800] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#F5B800]"
        >
          {brandLabel}
        </a>

        {/* Zone 2: Concise single-line navigation links (no admin link exposed to public visitors) */}
        <nav className="hidden lg:flex items-center gap-5 text-sm font-medium text-neutral-300">
          <a
            href="#before-after"
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b border-transparent hover:border-[#F5B800]"
          >
            {t.navBeforeAfter}
          </a>
          <a
            href="#simulator"
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b border-transparent hover:border-[#F5B800] text-[#F5B800]"
          >
            {t.navSimulator}
          </a>
          <a
            href="#services"
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b border-transparent hover:border-[#F5B800]"
          >
            {t.navServices}
          </a>
          <a
            href="#comparison"
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b border-transparent hover:border-[#F5B800]"
          >
            {t.navComparison}
          </a>
          <a
            href="#gallery"
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b border-transparent hover:border-[#F5B800]"
          >
            {t.navGallery}
          </a>
          <a
            href="#booking"
            className="hover:text-white transition-colors whitespace-nowrap shrink-0 py-1 border-b border-transparent hover:border-[#F5B800]"
          >
            {t.navBooking}
          </a>
        </nav>

        {/* Zone 3: Language Switcher + 1 primary CTA + Mobile menu trigger */}
        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setLanguage(language === 'ar' ? 'en' : 'ar')}
            aria-label={language === 'ar' ? 'Switch to English' : 'التبديل للعربية'}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/15 bg-[#171A21] text-xs font-semibold text-neutral-200 hover:border-[#F5B800]/60 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Globe className="w-3.5 h-3.5 text-[#F5B800]" />
            <span>{language === 'ar' ? 'EN' : 'عربي'}</span>
          </button>

          <button
            type="button"
            onClick={onSelectBooking}
            className="hidden sm:inline-flex items-center justify-center px-5 py-2.5 text-xs sm:text-sm font-bold text-[#0E1014] bg-[#F5B800] rounded-lg hover:bg-[#ffd033] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            {t.ctaBook}
          </button>

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Close menu' : 'Open menu'}
            className="lg:hidden inline-flex items-center justify-center w-11 h-11 rounded-lg border border-white/10 text-neutral-200 hover:bg-white/5"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <div className="lg:hidden border-t border-white/10 bg-[#14171D] px-4 py-4 space-y-2">
          <a
            href="#before-after"
            onClick={() => setMobileOpen(false)}
            className="block py-2.5 px-3 text-sm font-medium text-neutral-200 hover:bg-white/5 rounded-lg"
          >
            {t.navBeforeAfter}
          </a>
          <a
            href="#simulator"
            onClick={() => setMobileOpen(false)}
            className="block py-2.5 px-3 text-sm font-semibold text-[#F5B800] hover:bg-white/5 rounded-lg"
          >
            {t.navSimulator}
          </a>
          <a
            href="#services"
            onClick={() => setMobileOpen(false)}
            className="block py-2.5 px-3 text-sm font-medium text-neutral-200 hover:bg-white/5 rounded-lg"
          >
            {t.navServices}
          </a>
          <a
            href="#comparison"
            onClick={() => setMobileOpen(false)}
            className="block py-2.5 px-3 text-sm font-medium text-neutral-200 hover:bg-white/5 rounded-lg"
          >
            {t.navComparison}
          </a>
          <a
            href="#gallery"
            onClick={() => setMobileOpen(false)}
            className="block py-2.5 px-3 text-sm font-medium text-neutral-200 hover:bg-white/5 rounded-lg"
          >
            {t.navGallery}
          </a>
          <a
            href="#booking"
            onClick={() => setMobileOpen(false)}
            className="block py-2.5 px-3 text-sm font-semibold text-[#F5B800] hover:bg-white/5 rounded-lg"
          >
            {t.ctaBook}
          </a>
        </div>
      )}
    </header>
  );
}
