import { useState } from 'react';
import { BookmarkPlus, Check, Copy, Cpu, MessageSquare, Sparkles, Trash2 } from 'lucide-react';
import { usePlatform } from '../../context/PlatformContext';
import { getApiUrl } from '../../lib/apiBase';
import { AiToolMode } from '../../types/platform';

interface StructuredContentResult {
  heroTitle: string;
  heroSubtitle: string;
  scarcityTitle: string;
  scarcitySubtitle: string;
  seoKeywords: string;
}

export function AdminAiSuiteTab() {
  const {
    siteConfig,
    bookings,
    adminSettings,
    services,
    aiCampaigns,
    getAuthToken,
    saveSiteConfig,
    saveAiCampaign,
    removeAiCampaign,
  } = usePlatform();

  const [mode, setMode] = useState<AiToolMode>('marketing');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [outputText, setOutputText] = useState('');
  const [structuredContent, setStructuredContent] = useState<StructuredContentResult | null>(null);
  const [copied, setCopied] = useState(false);
  const [appliedContent, setAppliedContent] = useState(false);
  const [savedFlag, setSavedFlag] = useState(false);

  // Inputs per tool
  const [channel, setChannel] = useState('TikTok / Instagram Reels');
  const [targetAudience, setTargetAudience] = useState('أصحاب مراكز السمكرة والدهان في القاهرة والجيزة');
  const [offerFocus, setOfferFocus] = useState('تجربة مجانية على رفرف أو كبوت + كارت الولاء (4 سيارات + الخامسة مجاناً)');

  const [contentGoal, setContentGoal] = useState('رفع معدل تحويل الزوار لقائمة الانتظار (VIP) وإبراز الحفاظ على سُمك الصاج 85 ميكرون');
  const [contentTone, setContentTone] = useState('صناعي احترافي مقنع ومباشر');

  const [vehicleInfo, setVehicleInfo] = useState('مرسيدس W123 موديل 1983 فيها طبقات معجون بلدي سميكة وصدأ في العتب والرفارف');
  const [inquiryClientType, setInquiryClientType] = useState<'B2B' | 'B2C'>('B2C');
  const [inquiryArea, setInquiryArea] = useState('المعادي / القاهرة');

  const runAiTool = async () => {
    setLoading(true);
    setError('');
    setOutputText('');
    setStructuredContent(null);
    setAppliedContent(false);
    setSavedFlag(false);

    try {
      const token = await getAuthToken();
      if (!token) {
        throw new Error('يرجى تسجيل الدخول بحساب المدير لاستخدام أدوات الذكاء الاصطناعي.');
      }

      const b2bService = services.find((s) => s.segment === 'B2B');
      const b2cService = services.find((s) => s.segment === 'B2C');

      const payload =
        mode === 'marketing'
          ? { channel, target: targetAudience, offer: offerFocus, whatsapp: siteConfig.phone }
          : mode === 'pricing'
          ? {
              bookingsCount: bookings.length,
              waitlistCount: bookings.filter((b) => b.status === 'waitlist').length,
              directCost: adminSettings.directCostPerCarEgp,
              b2bPrice: b2bService ? (b2bService.priceMin + b2bService.priceMax) / 2 : 9250,
              b2cPrice: b2cService ? (b2cService.priceMin + b2cService.priceMax) / 2 : 12500,
              targetCars: adminSettings.targetMonthlyCars,
            }
          : mode === 'content'
          ? {
              currentTitle: siteConfig.heroTitle,
              goal: contentGoal,
              tone: contentTone,
            }
          : {
              vehicleInfo,
              clientType: inquiryClientType,
              area: inquiryArea,
              whatsapp: siteConfig.phone,
            };

      const resp = await fetch(getApiUrl('/api/ai/generate'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ mode, payload }),
      });

      const data = (await resp.json()) as {
        text?: string;
        structured?: StructuredContentResult;
        error?: string;
      };

      if (!resp.ok) {
        throw new Error(data.error || 'تعذر تشغيل الذكاء الاصطناعي حالياً.');
      }

      if (mode === 'content' && data.structured) {
        setStructuredContent(data.structured);
        setOutputText(
          `العنوان الرئيسي المقترح:\n${data.structured.heroTitle}\n\nالوصف الفرعي:\n${data.structured.heroSubtitle}\n\nشريط الحصرية:\n${data.structured.scarcityTitle}\n${data.structured.scarcitySubtitle}\n\nكلمات SEO:\n${data.structured.seoKeywords}`
        );
      } else {
        setOutputText(data.text || '');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'حدث خطأ أثناء المعالجة.');
    } finally {
      setLoading(false);
    }
  };

  const handleApplyToLiveSite = async () => {
    if (!structuredContent) return;
    await saveSiteConfig({
      ...siteConfig,
      heroTitle: structuredContent.heroTitle,
      heroSubtitle: structuredContent.heroSubtitle,
      scarcityTitle: structuredContent.scarcityTitle,
      scarcitySubtitle: structuredContent.scarcitySubtitle,
    });
    setAppliedContent(true);
  };

  const handleSaveCampaign = async () => {
    if (!outputText) return;
    const modeTitle =
      mode === 'marketing'
        ? `حملة ${channel}`
        : mode === 'pricing'
        ? 'تحليل التسعير والأرباح الشهري'
        : mode === 'content'
        ? 'نصوص واجهة الموقع المقترحة'
        : `تقدير ورد واتساب (${inquiryArea})`;

    await saveAiCampaign({
      toolType: mode,
      title: modeTitle,
      promptSummary:
        mode === 'marketing'
          ? targetAudience
          : mode === 'sales'
          ? vehicleInfo.slice(0, 120)
          : mode === 'content'
          ? contentGoal.slice(0, 120)
          : `هدف ${adminSettings.targetMonthlyCars} سيارات`,
      outputText,
      channel: mode === 'marketing' ? channel : 'Admin AI',
    });
    setSavedFlag(true);
  };

  const handleCopy = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // Ignore
    }
  };

  return (
    <div className="space-y-8">
      {/* Tool Selector */}
      <div className="flex flex-wrap items-center gap-2 p-1.5 rounded-xl bg-[#171A21] border border-white/10">
        {(
          [
            { id: 'marketing', label: 'استوديو الدعاية والنشر' },
            { id: 'pricing', label: 'محلل التسعير والتشغيل والأرباح' },
            { id: 'content', label: 'محرر المحتوى الذكي للموقع' },
            { id: 'sales', label: 'مساعد الرد الفني والواتساب' },
          ] as const
        ).map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setMode(tab.id);
              setError('');
            }}
            className={`px-4 py-2.5 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer ${
              mode === tab.id ? 'bg-[#F5B800] text-[#0E1014]' : 'text-neutral-300 hover:text-white'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* Input Configurator */}
        <div className="lg:col-span-5 p-6 rounded-xl bg-[#171A21] border border-white/10 space-y-5">
          <div className="flex items-center gap-2 text-[#F5B800]">
            <Cpu className="w-5 h-5" />
            <h2 className="text-base font-bold text-white">إعدادات التوليد الذكي</h2>
          </div>

          {mode === 'marketing' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-neutral-300">منصة النشر المستهدفة</label>
                <select
                  value={channel}
                  onChange={(e) => setChannel(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white"
                >
                  <option value="TikTok / Instagram Reels">TikTok / Instagram Reels (فيديو إثبات بصري)</option>
                  <option value="Facebook Ads">إعلانات فيسبوك ممولة (مراكز + أفراد)</option>
                  <option value="WhatsApp B2B Outreach">رسالة تعاقد مباشر لمراكز السمكرة والدهان</option>
                  <option value="YouTube Shorts & Google">محتوى تعريفي طويل + يوتيوب</option>
                </select>
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-neutral-300">الشريحة المستهدفة</label>
                <input
                  type="text"
                  value={targetAudience}
                  onChange={(e) => setTargetAudience(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white"
                />
              </div>

              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-neutral-300">العرض أو الرسالة المحورية</label>
                <textarea
                  rows={3}
                  value={offerFocus}
                  onChange={(e) => setOfferFocus(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white"
                />
              </div>
            </div>
          )}

          {mode === 'pricing' && (
            <div className="space-y-3 text-sm text-neutral-300">
              <p className="text-xs text-neutral-400 leading-relaxed">
                يقرأ المحلل الذكي بيانات التشغيل الفعلية من قاعدة البيانات:
              </p>
              <div className="p-3.5 rounded-lg bg-[#0E1014] border border-white/10 space-y-2 text-xs font-mono-num">
                <div className="flex justify-between">
                  <span className="text-neutral-400">الحجوزات الحالية:</span>
                  <span className="text-white">{bookings.length}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-400">التكلفة المباشرة للسيارة:</span>
                  <span className="text-white">{adminSettings.directCostPerCarEgp.toLocaleString('en-US')} ج.م</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-neutral-400">المستهدف الشهري:</span>
                  <span className="text-[#F5B800]">{adminSettings.targetMonthlyCars} سيارات</span>
                </div>
              </div>
              <p className="text-xs text-neutral-400">
                سيتم توليد خطة تسعير مرنة، اقتراحات باقات B2B، وخطة توزيع جغرافي للمقطورة في القاهرة والجيزة.
              </p>
            </div>
          )}

          {mode === 'content' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-neutral-300">هدف التحديث التحريري</label>
                <textarea
                  rows={3}
                  value={contentGoal}
                  onChange={(e) => setContentGoal(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white"
                />
              </div>
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-neutral-300">نبرة الخطاب</label>
                <input
                  type="text"
                  value={contentTone}
                  onChange={(e) => setContentTone(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white"
                />
              </div>
            </div>
          )}

          {mode === 'sales' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <label className="text-xs font-semibold text-neutral-300">وصف حالة السيارة أو طلب العميل</label>
                <textarea
                  rows={3}
                  value={vehicleInfo}
                  onChange={(e) => setVehicleInfo(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-neutral-300">تصنيف العميل</label>
                  <select
                    value={inquiryClientType}
                    onChange={(e) => setInquiryClientType(e.target.value as 'B2B' | 'B2C')}
                    className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white"
                  >
                    <option value="B2C">مالك سيارة (B2C)</option>
                    <option value="B2B">مركز سمكرة (B2B)</option>
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-semibold text-neutral-300">المنطقة</label>
                  <input
                    type="text"
                    value={inquiryArea}
                    onChange={(e) => setInquiryArea(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white"
                  />
                </div>
              </div>
            </div>
          )}

          <button
            type="button"
            onClick={runAiTool}
            disabled={loading}
            className="w-full py-3 px-5 rounded-lg bg-[#F5B800] text-[#0E1014] font-bold text-sm hover:bg-[#ffd033] disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>{loading ? 'جاري التحليل والتوليد بالذكاء الاصطناعي...' : 'توليد بالذكاء الاصطناعي الآن'}</span>
          </button>

          {error && (
            <div className="p-3.5 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
              {error}
            </div>
          )}
        </div>

        {/* AI Output Viewport */}
        <div className="lg:col-span-7 p-6 rounded-xl bg-[#171A21] border border-white/10 flex flex-col justify-between space-y-4">
          <div className="space-y-3">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <h3 className="text-base font-bold text-white">المخرجات الجاهزة للاستخدام</h3>
              {outputText && (
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleCopy(outputText)}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/5 border border-white/10 text-xs text-neutral-200 hover:bg-white/10 cursor-pointer"
                  >
                    {copied ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copied ? 'تم النسخ' : 'نسخ النص'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSaveCampaign}
                    disabled={savedFlag}
                    className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-white/5 border border-white/10 text-xs text-[#F5B800] hover:bg-white/10 cursor-pointer"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    <span>{savedFlag ? 'محفوظ بالسجل' : 'حفظ بالسجل'}</span>
                  </button>
                </div>
              )}
            </div>

            {outputText ? (
              <pre className="whitespace-pre-wrap font-sans text-sm text-neutral-200 leading-relaxed bg-[#0E1014] p-4 rounded-lg border border-white/10 max-h-[420px] overflow-y-auto">
                {outputText}
              </pre>
            ) : (
              <div className="py-16 text-center text-sm text-neutral-400">
                اختر الأداة المطلوبة واضغط على «توليد بالذكاء الاصطناعي الآن» للحصول على نصوص دعائية أو خطط تشغيل أو ردود مبيعات فورية.
              </div>
            )}
          </div>

          {structuredContent && (
            <div className="pt-2 border-t border-white/10 flex flex-wrap items-center justify-between gap-3">
              <span className="text-xs text-neutral-400">
                يمكنك تطبيق هذه النصوص مباشرة على واجهة الموقع الرئيسية.
              </span>
              <button
                type="button"
                onClick={handleApplyToLiveSite}
                className="px-4 py-2 rounded-lg bg-emerald-500 text-[#0E1014] text-xs font-bold hover:bg-emerald-400 cursor-pointer"
              >
                {appliedContent ? 'تم التحديث على الموقع بنجاح' : 'تطبيق النصوص مباشرة على الموقع'}
              </button>
            </div>
          )}

          {mode === 'sales' && outputText && (
            <div className="pt-2 border-t border-white/10 flex justify-end">
              <a
                href={`https://wa.me/?text=${encodeURIComponent(outputText)}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#25D366] text-[#0E1014] text-xs font-bold"
              >
                <MessageSquare className="w-3.5 h-3.5" />
                <span>مشاركة الرد عبر واتساب</span>
              </a>
            </div>
          )}
        </div>
      </div>

      {/* Saved AI Campaigns History */}
      <div className="p-6 rounded-xl bg-[#171A21] border border-white/10 space-y-4">
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h3 className="text-base font-bold text-white">سجل الحملات والتحليلات المحفوظة</h3>
          <span className="text-xs font-mono-num text-neutral-400">{aiCampaigns.length} سجل</span>
        </div>

        {aiCampaigns.length === 0 ? (
          <p className="text-xs text-neutral-400">لم يتم حفظ أي مخرجات ذكاء اصطناعي بعد.</p>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {aiCampaigns.map((c) => (
              <div key={c.id} className="p-4 rounded-lg bg-[#0E1014] border border-white/10 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-bold text-[#F5B800] truncate">{c.title}</div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleCopy(c.outputText)}
                      className="p-1.5 text-neutral-400 hover:text-white cursor-pointer"
                      title="نسخ"
                    >
                      <Copy className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => removeAiCampaign(c.id)}
                      className="p-1.5 text-red-400 hover:text-red-300 cursor-pointer"
                      title="حذف"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
                <p className="text-xs text-neutral-300 line-clamp-3 whitespace-pre-wrap">{c.outputText}</p>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
