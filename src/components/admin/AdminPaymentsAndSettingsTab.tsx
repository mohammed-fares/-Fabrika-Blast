import { useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw, Save, ShieldCheck } from 'lucide-react';
import { usePlatform } from '../../context/PlatformContext';
import { getApiUrl } from '../../lib/apiBase';
import { AdminSettings, PaymentMethodId, SiteConfig } from '../../types/platform';

interface AdminPaymentsAndSettingsTabProps {
  mode: 'payments' | 'settings';
}

interface HealthStatus {
  status: string;
  geminiConfigured: boolean;
  firebaseConfigured: boolean;
  paymobServerConfigured: boolean;
  fawryServerConfigured: boolean;
  passwordAuthConfigured?: boolean;
  timestamp: string;
}

const GATEWAY_OPTIONS: { id: PaymentMethodId; label: string; desc: string }[] = [
  { id: 'instapay', label: 'إنستاباي (InstaPay)', desc: 'تحويل فوري على عنوان الدفع IPA' },
  { id: 'vodafone_cash', label: 'فودافون كاش / المحافظ الإلكترونية', desc: 'استقبال العربون على محفظة المشروع' },
  { id: 'fawry', label: 'فوري باي (Fawry)', desc: 'إصدار كود سداد فوري لكل حجز' },
  { id: 'card', label: 'بطاقات بنكية (Paymob / Visa / Mastercard)', desc: 'الدفع الإلكتروني بالبطاقات البنكية' },
  { id: 'cash_on_site', label: 'الدفع عند المعاينة والتنفيذ', desc: 'كاش أو ماكينة POS داخل الورشة' },
];

export function AdminPaymentsAndSettingsTab({ mode }: AdminPaymentsAndSettingsTabProps) {
  const {
    siteConfig,
    adminSettings,
    firestoreConnected,
    isAdmin,
    saveSiteConfig,
    saveAdminSettings,
  } = usePlatform();

  const [configDraft, setConfigDraft] = useState<SiteConfig>(siteConfig);
  const [adminDraft, setAdminDraft] = useState<AdminSettings>(adminSettings);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setConfigDraft(siteConfig);
  }, [siteConfig]);

  useEffect(() => {
    setAdminDraft(adminSettings);
  }, [adminSettings]);

  const [health, setHealth] = useState<HealthStatus | null>(null);
  const [checkingHealth, setCheckingHealth] = useState(false);

  const checkHealth = async () => {
    setCheckingHealth(true);
    try {
      const resp = await fetch(getApiUrl('/api/health'));
      if (resp.ok) {
        setHealth((await resp.json()) as HealthStatus);
      }
    } catch {
      // ignore
    } finally {
      setCheckingHealth(false);
    }
  };

  useEffect(() => {
    if (mode === 'settings') {
      checkHealth();
    }
  }, [mode]);

  const toggleGateway = (id: PaymentMethodId) => {
    setConfigDraft((prev) => {
      const exists = prev.enabledGateways.includes(id);
      const next = exists
        ? prev.enabledGateways.filter((g) => g !== id)
        : [...prev.enabledGateways, id];
      return { ...prev, enabledGateways: next.length > 0 ? next : ['cash_on_site'] };
    });
  };

  const handleSaveAll = async () => {
    setSaving(true);
    try {
      await saveSiteConfig(configDraft);
      await saveAdminSettings(adminDraft);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  if (mode === 'payments') {
    return (
      <div className="space-y-6">
        <div className="p-6 rounded-xl bg-[#171A21] border border-white/10 space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
            <div>
              <h2 className="text-base font-bold text-white">ربط وإدارة بوابات الدفع الإلكتروني</h2>
              <p className="text-xs text-neutral-400">
                تفعيل وسائل الدفع الظاهرة للعملاء وإعداد حسابات التحصيل وعربون جدية الحجز
              </p>
            </div>
            <button
              type="button"
              onClick={handleSaveAll}
              disabled={saving}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#F5B800] text-[#0E1014] text-xs font-bold hover:bg-[#ffd033] cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'جاري الحفظ...' : savedNotice ? 'تم الحفظ بنجاح' : 'حفظ إعدادات الدفع'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {GATEWAY_OPTIONS.map((gw) => {
              const active = configDraft.enabledGateways.includes(gw.id);
              return (
                <button
                  key={gw.id}
                  type="button"
                  onClick={() => toggleGateway(gw.id)}
                  className={`p-4 rounded-xl border text-right transition-colors cursor-pointer flex items-start justify-between gap-3 ${
                    active
                      ? 'bg-[#F5B800]/10 border-[#F5B800] text-white'
                      : 'bg-[#0E1014] border-white/10 text-neutral-400'
                  }`}
                >
                  <div>
                    <div className="text-sm font-bold text-white">{gw.label}</div>
                    <div className="text-xs text-neutral-400 mt-0.5">{gw.desc}</div>
                  </div>
                  <span className={`text-xs font-bold ${active ? 'text-[#F5B800]' : 'text-neutral-500'}`}>
                    {active ? 'مفعّلة' : 'معطّلة'}
                  </span>
                </button>
              );
            })}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-white/10">
            <div className="space-y-1">
              <label className="text-xs text-neutral-400">قيمة العربون الافتراضي للحجز (ج.م)</label>
              <input
                type="number"
                value={configDraft.depositAmountEgp}
                onChange={(e) => setConfigDraft({ ...configDraft, depositAmountEgp: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 font-mono-num text-sm text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-neutral-400">عنوان إنستاباي (InstaPay IPA)</label>
              <input
                type="text"
                dir="ltr"
                value={configDraft.instapayHandle}
                onChange={(e) => setConfigDraft({ ...configDraft, instapayHandle: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 font-mono-num text-sm text-white text-left"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-neutral-400">رقم محفظة فودافون كاش / المحافظ</label>
              <input
                type="text"
                dir="ltr"
                value={configDraft.vodafoneCashNumber}
                onChange={(e) => setConfigDraft({ ...configDraft, vodafoneCashNumber: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 font-mono-num text-sm text-white text-left"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-neutral-400">كود تاجر فوري (Fawry Merchant Code)</label>
              <input
                type="text"
                dir="ltr"
                value={configDraft.fawryMerchantCode}
                onChange={(e) => setConfigDraft({ ...configDraft, fawryMerchantCode: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 font-mono-num text-sm text-white text-left"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-neutral-400">معرّف Paymob Integration ID</label>
              <input
                type="text"
                dir="ltr"
                value={adminDraft.paymobIntegrationId}
                onChange={(e) => setAdminDraft({ ...adminDraft, paymobIntegrationId: e.target.value })}
                placeholder="مثال: 4419283"
                className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 font-mono-num text-sm text-white text-left"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-neutral-400">رابط بوابة Paymob Iframe المباشر (اختياري)</label>
              <input
                type="url"
                dir="ltr"
                value={configDraft.paymobIframeUrl}
                onChange={(e) => setConfigDraft({ ...configDraft, paymobIframeUrl: e.target.value })}
                placeholder="https://accept.paymob.com/api/acceptance/iframes/..."
                className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 font-mono-num text-xs text-white text-left"
              />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Social Links, WhatsApp & Readiness Audit
  const auditItems = [
    {
      label: 'اتصال قاعدة البيانات (Firestore)',
      ok: firestoreConnected,
      detail: firestoreConnected ? 'متصل وجاهز للحفظ الفوري' : 'يرجى مراجعة الاتصال',
    },
    {
      label: 'حماية لوحة التحكم وصلاحيات المدير',
      ok: isAdmin,
      detail: 'محمية بمصادقة جوجل وقواعد أمان صارمة',
    },
    {
      label: 'محرك الذكاء الاصطناعي (Gemini 4 Hydrogen)',
      ok: Boolean(health?.geminiConfigured),
      detail: health?.geminiConfigured ? 'متصل على الخادم بنجاح' : 'تحقق من مفتاح Gemini في Settings > Secrets',
    },
    {
      label: 'ربط الواتساب والهاتف الرسمي',
      ok: configDraft.whatsapp.length >= 8 && configDraft.phone.length >= 8,
      detail: `رقم الواتساب النشط: ${configDraft.whatsapp}`,
    },
    {
      label: 'بوابات الدفع الإلكتروني',
      ok: configDraft.enabledGateways.length > 0,
      detail: `${configDraft.enabledGateways.length} وسائل دفع مفعلة`,
    },
  ];

  return (
    <div className="space-y-8">
      {/* Contact, WhatsApp & Social Links */}
      <div className="p-6 rounded-xl bg-[#171A21] border border-white/10 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div>
            <h2 className="text-base font-bold text-white">روابط التواصل الاجتماعي والواتساب والمناطق</h2>
            <p className="text-xs text-neutral-400">تحديث أرقام التواصل وقالب رسالة الحجز التلقائية</p>
          </div>
          <button
            type="button"
            onClick={handleSaveAll}
            disabled={saving}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#F5B800] text-[#0E1014] text-xs font-bold hover:bg-[#ffd033] cursor-pointer"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'جاري الحفظ...' : savedNotice ? 'تم الحفظ' : 'حفظ الروابط'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs text-neutral-400">رقم الهاتف المعروض</label>
            <input
              type="text"
              dir="ltr"
              value={configDraft.phone}
              onChange={(e) => setConfigDraft({ ...configDraft, phone: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 font-mono-num text-sm text-white text-left"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-neutral-400">رقم واتساب الدولي (مثال: 201025039382)</label>
            <input
              type="text"
              dir="ltr"
              value={configDraft.whatsapp}
              onChange={(e) => setConfigDraft({ ...configDraft, whatsapp: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 font-mono-num text-sm text-white text-left"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-neutral-400">رابط Facebook</label>
            <input
              type="url"
              dir="ltr"
              value={configDraft.facebookUrl}
              onChange={(e) => setConfigDraft({ ...configDraft, facebookUrl: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-xs text-white text-left"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-neutral-400">رابط Instagram</label>
            <input
              type="url"
              dir="ltr"
              value={configDraft.instagramUrl}
              onChange={(e) => setConfigDraft({ ...configDraft, instagramUrl: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-xs text-white text-left"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-neutral-400">رابط TikTok</label>
            <input
              type="url"
              dir="ltr"
              value={configDraft.tiktokUrl}
              onChange={(e) => setConfigDraft({ ...configDraft, tiktokUrl: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-xs text-white text-left"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-neutral-400">رابط YouTube</label>
            <input
              type="url"
              dir="ltr"
              value={configDraft.youtubeUrl}
              onChange={(e) => setConfigDraft({ ...configDraft, youtubeUrl: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-xs text-white text-left"
            />
          </div>
        </div>

        <div className="space-y-1">
          <label className="text-xs text-neutral-400">مناطق التغطية الميدانية</label>
          <input
            type="text"
            value={configDraft.serviceAreas}
            onChange={(e) => setConfigDraft({ ...configDraft, serviceAreas: e.target.value })}
            className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white"
          />
        </div>
      </div>

      {/* Launch Readiness Audit */}
      <div className="p-6 rounded-xl bg-[#171A21] border border-white/10 space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-5 h-5 text-[#F5B800]" />
            <div>
              <h2 className="text-base font-bold text-white">تدقيق جاهزية المنصة للعمل والنشر</h2>
              <p className="text-xs text-neutral-400">فحص فوري لسلامة الاتصال والأمان والذكاء الاصطناعي وبوابات الدفع</p>
            </div>
          </div>
          <button
            type="button"
            onClick={checkHealth}
            disabled={checkingHealth}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white/10 text-xs text-white hover:bg-white/15 cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${checkingHealth ? 'animate-spin' : ''}`} />
            <span>إعادة الفحص</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {auditItems.map((item) => (
            <div
              key={item.label}
              className="p-3.5 rounded-lg bg-[#0E1014] border border-white/10 flex items-start justify-between gap-3"
            >
              <div>
                <div className="text-sm font-semibold text-white">{item.label}</div>
                <div className="text-xs text-neutral-400 mt-0.5">{item.detail}</div>
              </div>
              <span
                className={`inline-flex items-center gap-1 text-xs font-bold shrink-0 ${
                  item.ok ? 'text-emerald-400' : 'text-amber-400'
                }`}
              >
                <CheckCircle2 className="w-4 h-4" />
                <span>{item.ok ? 'جاهز' : 'مراجعة'}</span>
              </span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
