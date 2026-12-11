import React, { useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Box,
  CalendarCheck2,
  Cpu,
  CreditCard,
  Database,
  Globe,
  KeyRound,
  LayoutDashboard,
  Lock,
  LogIn,
  LogOut,
  Menu,
  PackageCheck,
  PenTool,
  Share2,
  SlidersHorizontal,
  Tag,
  X,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { UI_COPY } from '../data/i18n';
import { signInWithGooglePopup } from '../lib/firebase';
import { AdminAiSuiteTab } from './admin/AdminAiSuiteTab';
import { AdminBookingsTab } from './admin/AdminBookingsTab';
import { AdminCarInspection3DTab } from './admin/AdminCarInspection3DTab';
import { AdminCmsAndPricingTab } from './admin/AdminCmsAndPricingTab';
import { AdminOverviewTab } from './admin/AdminOverviewTab';
import { AdminPaymentsAndSettingsTab } from './admin/AdminPaymentsAndSettingsTab';
import { AdminSocialPublisherTab } from './admin/AdminSocialPublisherTab';
import { AdminWordPressAndSecurityTab } from './admin/AdminWordPressAndSecurityTab';

type AdminSection =
  | 'overview'
  | 'bookings'
  | 'inspection-3d'
  | 'ai-suite'
  | 'social-studio'
  | 'pricing'
  | 'cms'
  | 'payments'
  | 'settings'
  | 'wordpress-security';

export function AdminDashboard({ onBackToSite }: { onBackToSite: () => void }) {
  const {
    language,
    setLanguage,
    authReady,
    authStatus,
    user,
    isFirebaseAdmin,
    isAdmin,
    isSeededInDb,
    seedDefaultData,
    bootstrapAdminPassword,
    loginWithPassword,
    logoutAdmin,
    siteConfig,
  } = usePlatform();

  const t = UI_COPY[language];
  const [activeTab, setActiveTab] = useState<AdminSection>('overview');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  // Password Gate State
  const [passwordInput, setPasswordInput] = useState('');
  const [confirmPasswordInput, setConfirmPasswordInput] = useState('');
  const [authLoading, setAuthLoading] = useState(false);
  const [authError, setAuthError] = useState('');
  const [seeding, setSeeding] = useState(false);

  const navItems: { id: AdminSection; label: string; icon: typeof LayoutDashboard }[] = [
    { id: 'overview', label: t.navAdmin.overview, icon: LayoutDashboard },
    { id: 'bookings', label: t.navAdmin.bookings, icon: CalendarCheck2 },
    { id: 'inspection-3d', label: t.navAdmin.inspection3d, icon: Box },
    { id: 'ai-suite', label: t.navAdmin.aiSuite, icon: Cpu },
    { id: 'social-studio', label: t.navAdmin.socialStudio, icon: Share2 },
    { id: 'pricing', label: t.navAdmin.pricing, icon: Tag },
    { id: 'cms', label: t.navAdmin.cms, icon: PenTool },
    { id: 'payments', label: t.navAdmin.payments, icon: CreditCard },
    { id: 'settings', label: t.navAdmin.settings, icon: SlidersHorizontal },
    { id: 'wordpress-security', label: t.navAdmin.wordpressSecurity, icon: PackageCheck },
  ];

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError('');

    const needsBootstrap = !authStatus.hasPasswordConfigured && !authStatus.usingEnvPasscode;
    if (needsBootstrap) {
      if (passwordInput.length < 6) {
        setAuthError(language === 'en' ? 'Password must be at least 6 characters.' : 'يجب أن تتكون كلمة السر من 6 أحرف على الأقل.');
        return;
      }
      if (passwordInput !== confirmPasswordInput) {
        setAuthError(language === 'en' ? 'Passwords do not match.' : 'كلمتا السر غير متطابقتين.');
        return;
      }
      setAuthLoading(true);
      try {
        await bootstrapAdminPassword(passwordInput);
        setPasswordInput('');
        setConfirmPasswordInput('');
      } catch (err) {
        setAuthError(err instanceof Error ? err.message : 'Bootstrap failed.');
      } finally {
        setAuthLoading(false);
      }
      return;
    }

    setAuthLoading(true);
    try {
      await loginWithPassword(passwordInput);
      setPasswordInput('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGoogleLogin = async () => {
    setAuthError('');
    try {
      await signInWithGooglePopup();
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Google Sign-In failed.');
    }
  };

  const handleSeed = async () => {
    setSeeding(true);
    try {
      await seedDefaultData();
    } finally {
      setSeeding(false);
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen bg-[#0E1014] text-white flex items-center justify-center p-6">
        <div className="text-sm text-neutral-400">
          {language === 'en' ? 'Verifying admin session...' : 'جاري التحقق من الجلسة...'}
        </div>
      </div>
    );
  }

  if (!isAdmin) {
    const needsBootstrap = !authStatus.hasPasswordConfigured && !authStatus.usingEnvPasscode;
    return (
      <div className="min-h-screen bg-[#0E1014] text-white flex items-center justify-center p-6">
        <div className="max-w-md w-full rounded-xl bg-[#171A21] border border-white/15 p-7 space-y-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-bold text-[#F5B800] inline-flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5" />
              <span>{siteConfig.brandName}</span>
            </span>
            <button
              type="button"
              onClick={() => setLanguage(language === 'ar' ? 'en' : 'ar')}
              className="px-2.5 py-1 rounded border border-white/10 text-xs text-neutral-300 hover:text-white cursor-pointer"
            >
              {language === 'ar' ? 'EN' : 'عربي'}
            </button>
          </div>

          <div className="space-y-1.5">
            <h1 className="text-xl font-bold text-white">
              {needsBootstrap ? t.adminBootstrapTitle : t.adminGateTitle}
            </h1>
            <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">
              {needsBootstrap ? t.adminBootstrapSubtitle : t.adminGateSubtitle}
            </p>
          </div>

          {user && !isFirebaseAdmin && (
            <div className="p-3 rounded-lg bg-amber-500/10 border border-amber-500/30 text-xs text-amber-200 space-y-1">
              <div>
                {language === 'en'
                  ? `Signed in Google account (${user.email}) is not on the allowlist. Use admin password below.`
                  : `حساب جوجل (${user.email}) غير مصرح له بالإدارة. استخدم كلمة سر الإدارة أدناه.`}
              </div>
            </div>
          )}

          <form onSubmit={handlePasswordSubmit} className="space-y-3.5">
            <div className="space-y-1">
              <label className="text-xs font-semibold text-neutral-300">{t.adminPasswordLabel}</label>
              <input
                type="password"
                required
                dir="ltr"
                minLength={needsBootstrap ? 6 : 1}
                value={passwordInput}
                onChange={(e) => setPasswordInput(e.target.value)}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white text-left focus:outline-none focus:border-[#F5B800]"
              />
            </div>

            {needsBootstrap && (
              <div className="space-y-1">
                <label className="text-xs font-semibold text-neutral-300">{t.adminPasswordConfirmLabel}</label>
                <input
                  type="password"
                  required
                  dir="ltr"
                  minLength={6}
                  value={confirmPasswordInput}
                  onChange={(e) => setConfirmPasswordInput(e.target.value)}
                  placeholder="••••••••"
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white text-left focus:outline-none focus:border-[#F5B800]"
                />
              </div>
            )}

            {authError && (
              <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                {authError}
              </div>
            )}

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-3 px-5 rounded-lg bg-[#F5B800] text-[#0E1014] font-bold text-sm hover:bg-[#ffd033] disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <KeyRound className="w-4 h-4" />
              <span>
                {authLoading
                  ? '...'
                  : needsBootstrap
                  ? t.adminBootstrapBtn
                  : t.adminLoginBtn}
              </span>
            </button>
          </form>

          <div className="pt-2 border-t border-white/10 space-y-2.5">
            <button
              type="button"
              onClick={handleGoogleLogin}
              className="w-full py-2.5 px-4 rounded-lg bg-white/5 border border-white/10 text-xs font-semibold text-neutral-200 hover:bg-white/10 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <LogIn className="w-3.5 h-3.5 text-[#F5B800]" />
              <span>{t.adminGoogleBtn}</span>
            </button>

            <button
              type="button"
              onClick={onBackToSite}
              className="w-full py-2 px-4 rounded-lg text-xs text-neutral-400 hover:text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
            >
              {language === 'en' ? <ArrowLeft className="w-3.5 h-3.5" /> : <ArrowRight className="w-3.5 h-3.5" />}
              <span>{t.backToSite}</span>
            </button>
          </div>
        </div>
      </div>
    );
  }

  const currentNav = navItems.find((item) => item.id === activeTab) || navItems[0];

  return (
    <div className="min-h-screen bg-[#0E1014] text-[#F3F4F6] flex">
      {/* Desktop Sidebar */}
      <aside
        className={`hidden lg:flex lg:w-[270px] shrink-0 flex-col justify-between bg-[#14171D] ${
          language === 'en' ? 'border-r' : 'border-l'
        } border-white/10 p-5`}
      >
        <div className="space-y-6">
          <div className="pb-4 border-b border-white/10">
            <div className="text-lg font-bold text-[#F5B800]">
              {language === 'en' ? siteConfig.brandNameEn || 'FABRIKA BLAST' : siteConfig.brandName}
            </div>
            <div className="text-xs text-neutral-400 mt-0.5">{t.adminTitle}</div>
          </div>

          <nav className="space-y-1.5">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setActiveTab(item.id)}
                  className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-semibold transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#F5B800] text-[#0E1014]'
                      : 'text-neutral-300 hover:bg-white/5 hover:text-white'
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        <div className="pt-4 border-t border-white/10 space-y-2">
          <div className="text-xs text-neutral-400 truncate font-mono-num">
            {user?.email || (language === 'en' ? 'Password Admin Session' : 'جلسة إدارة محمية بكلمة سر')}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onBackToSite}
              className="flex-1 inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-white/5 border border-white/10 text-xs text-neutral-200 hover:bg-white/10 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5" />
              <span>{t.backToSite}</span>
            </button>
            <button
              type="button"
              onClick={() => logoutAdmin()}
              title={language === 'en' ? 'Sign Out' : 'تسجيل الخروج'}
              className="p-2 rounded-lg bg-white/5 border border-white/10 text-neutral-300 hover:text-red-400 cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Breadcrumb Bar */}
        <header className="h-16 bg-[#14171D] border-b border-white/10 px-4 sm:px-6 flex items-center justify-between gap-4 sticky top-0 z-30">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-lg border border-white/10 text-neutral-200"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2 text-sm truncate">
              <span className="font-bold text-white truncate">{currentNav.label}</span>
            </div>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={() => setLanguage(language === 'ar' ? 'en' : 'ar')}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-white/15 bg-[#0E1014] text-xs font-semibold text-neutral-200 hover:border-[#F5B800] cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-[#F5B800]" />
              <span>{language === 'ar' ? 'EN' : 'عربي'}</span>
            </button>

            {!isSeededInDb && (
              <button
                type="button"
                onClick={handleSeed}
                disabled={seeding}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-emerald-500 text-[#0E1014] text-xs font-bold hover:bg-emerald-400 whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Database className="w-3.5 h-3.5" />
                <span>{seeding ? '...' : language === 'en' ? 'Save Default Data' : 'حفظ البيانات الافتراضية'}</span>
              </button>
            )}
            <button
              type="button"
              onClick={onBackToSite}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 text-xs font-semibold text-white hover:bg-white/15 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Globe className="w-3.5 h-3.5 text-[#F5B800]" />
              <span>{t.liveSiteBtn}</span>
            </button>
          </div>
        </header>

        {/* Active Module */}
        <main className="p-4 sm:p-6 lg:p-8 max-w-[1320px] w-full mx-auto">
          {activeTab === 'overview' && <AdminOverviewTab />}
          {activeTab === 'bookings' && <AdminBookingsTab />}
          {activeTab === 'inspection-3d' && <AdminCarInspection3DTab />}
          {activeTab === 'ai-suite' && <AdminAiSuiteTab />}
          {activeTab === 'social-studio' && <AdminSocialPublisherTab />}
          {activeTab === 'pricing' && <AdminCmsAndPricingTab mode="pricing" />}
          {activeTab === 'cms' && <AdminCmsAndPricingTab mode="cms" />}
          {activeTab === 'payments' && <AdminPaymentsAndSettingsTab mode="payments" />}
          {activeTab === 'settings' && <AdminPaymentsAndSettingsTab mode="settings" />}
          {activeTab === 'wordpress-security' && <AdminWordPressAndSecurityTab />}
        </main>
      </div>

      {/* Mobile Sidebar Drawer */}
      {mobileMenuOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/75 lg:hidden flex"
          onClick={() => setMobileMenuOpen(false)}
        >
          <div
            className="w-72 bg-[#14171D] h-full p-5 flex flex-col justify-between border-l border-white/10 overflow-y-auto"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="space-y-5">
              <div className="flex items-center justify-between border-b border-white/10 pb-3">
                <span className="font-bold text-[#F5B800]">{siteConfig.brandName}</span>
                <button type="button" onClick={() => setMobileMenuOpen(false)} className="p-1.5 text-neutral-400">
                  <X className="w-5 h-5" />
                </button>
              </div>
              <nav className="space-y-1.5">
                {navItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setActiveTab(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-3.5 py-2.5 rounded-lg text-sm font-semibold ${
                        activeTab === item.id ? 'bg-[#F5B800] text-[#0E1014]' : 'text-neutral-300'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </nav>
            </div>
            <button
              type="button"
              onClick={() => logoutAdmin()}
              className="w-full py-2.5 px-4 rounded-lg border border-white/10 text-xs text-red-400 font-semibold mt-4"
            >
              {language === 'en' ? 'Sign Out' : 'تسجيل الخروج'}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
