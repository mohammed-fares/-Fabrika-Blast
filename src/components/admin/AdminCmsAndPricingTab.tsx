import { useEffect, useState } from 'react';
import { Image as ImageIcon, Plus, Save, SlidersHorizontal, Sparkles, Trash2 } from 'lucide-react';
import { usePlatform } from '../../context/PlatformContext';
import { getApiUrl } from '../../lib/apiBase';
import {
  BeforeAfterPair,
  ClientSegment,
  GalleryCategory,
  GalleryItem,
  PROJECT_MEDIA_ASSETS,
  ServicePackage,
  SiteConfig,
} from '../../types/platform';
import { MediaImage } from '../MediaImage';

interface AdminCmsAndPricingTabProps {
  mode: 'pricing' | 'cms';
}

type PickerTarget = 'hero' | 'service' | 'gallery' | 'pair_before' | 'pair_after' | null;

export function AdminCmsAndPricingTab({ mode }: AdminCmsAndPricingTabProps) {
  const {
    siteConfig,
    services,
    gallery,
    beforeAfterPairs,
    getAuthToken,
    saveSiteConfig,
    saveService,
    removeService,
    saveGalleryItem,
    removeGalleryItem,
    saveBeforeAfterPair,
    removeBeforeAfterPair,
  } = usePlatform();

  // CMS State
  const [configDraft, setConfigDraft] = useState<SiteConfig>(siteConfig);
  const [savingConfig, setSavingConfig] = useState(false);
  const [savedConfig, setSavedConfig] = useState(false);
  const [translatingEn, setTranslatingEn] = useState(false);
  const [showMediaPicker, setShowMediaPicker] = useState<PickerTarget>(null);

  useEffect(() => {
    setConfigDraft(siteConfig);
  }, [siteConfig]);

  // Service Editor State
  const [editingService, setEditingService] = useState<ServicePackage | null>(null);
  const [featuresText, setFeaturesText] = useState('');
  const [savingService, setSavingService] = useState(false);

  // Gallery Editor State
  const [editingGallery, setEditingGallery] = useState<GalleryItem | null>(null);
  const [savingGallery, setSavingGallery] = useState(false);

  // Before/After Editor State
  const [editingPair, setEditingPair] = useState<BeforeAfterPair | null>(null);
  const [savingPair, setSavingPair] = useState(false);

  const handleSaveSiteConfig = async () => {
    setSavingConfig(true);
    try {
      await saveSiteConfig(configDraft);
      setSavedConfig(true);
      setTimeout(() => setSavedConfig(false), 2500);
    } finally {
      setSavingConfig(false);
    }
  };

  const handleAutoTranslateEnglish = async () => {
    setTranslatingEn(true);
    try {
      const token = await getAuthToken();
      if (!token) return;
      const resp = await fetch(getApiUrl('/api/ai/generate'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          mode: 'translate_bilingual',
          payload: {
            heroTitle: configDraft.heroTitle,
            heroSubtitle: configDraft.heroSubtitle,
            scarcityTitle: configDraft.scarcityTitle,
            scarcitySubtitle: configDraft.scarcitySubtitle,
          },
        }),
      });
      const data = (await resp.json()) as {
        structured?: {
          heroTitleEn?: string;
          heroSubtitleEn?: string;
          scarcityTitleEn?: string;
          scarcitySubtitleEn?: string;
        };
      };
      if (resp.ok && data.structured) {
        setConfigDraft((prev) => ({
          ...prev,
          heroTitleEn: data.structured?.heroTitleEn || prev.heroTitleEn,
          heroSubtitleEn: data.structured?.heroSubtitleEn || prev.heroSubtitleEn,
          scarcityTitleEn: data.structured?.scarcityTitleEn || prev.scarcityTitleEn,
          scarcitySubtitleEn: data.structured?.scarcitySubtitleEn || prev.scarcitySubtitleEn,
        }));
      }
    } finally {
      setTranslatingEn(false);
    }
  };

  const openServiceEditor = (s?: ServicePackage) => {
    const target: ServicePackage = s || {
      id: `srv-${Date.now()}`,
      title: 'باقة جديدة',
      titleEn: 'New Service Package',
      subtitle: 'وصف مختصر للخدمة',
      subtitleEn: 'Short service summary',
      segment: 'B2C',
      priceMin: 9000,
      priceMax: 12000,
      depositAmount: 1000,
      durationLabel: '3 ساعات',
      durationLabelEn: '3 Hours',
      features: ['تقشير كامل على الصاج الأصلي', 'حماية مانعة للصدأ 72 ساعة'],
      imageUrl: PROJECT_MEDIA_ASSETS[0].url,
      isFeatured: false,
      isActive: true,
      sortOrder: services.length + 1,
    };
    setEditingService(target);
    setFeaturesText(target.features.join('\n'));
  };

  const handleSaveService = async () => {
    if (!editingService) return;
    setSavingService(true);
    try {
      await saveService({
        ...editingService,
        features: featuresText
          .split('\n')
          .map((line) => line.trim())
          .filter(Boolean)
          .slice(0, 10),
      });
      setEditingService(null);
    } finally {
      setSavingService(false);
    }
  };

  const openGalleryEditor = (g?: GalleryItem) => {
    const target: GalleryItem = g || {
      id: `gal-${Date.now()}`,
      title: 'عمل جديد على الصاج الأصلي',
      titleEn: 'New Bare Metal Restoration',
      category: 'modern',
      carModel: 'Mercedes-Benz',
      durationHours: '3 ساعات',
      metalGaugeUm: '85 µm',
      summary: 'تقشير كامل بدون تجريح أو تمويج للصاج.',
      imageUrl: PROJECT_MEDIA_ASSETS[1].url,
      isActive: true,
      sortOrder: gallery.length + 1,
    };
    setEditingGallery(target);
  };

  const handleSaveGallery = async () => {
    if (!editingGallery) return;
    setSavingGallery(true);
    try {
      await saveGalleryItem(editingGallery);
      setEditingGallery(null);
    } finally {
      setSavingGallery(false);
    }
  };

  const openPairEditor = (p?: BeforeAfterPair) => {
    const target: BeforeAfterPair = p || {
      id: `ba-${Date.now()}`,
      titleAr: 'مقارنة جديدة قبل وبعد السفع الرطب',
      titleEn: 'New Before & After Blasting Comparison',
      subtitleAr: 'اسحب المؤشر لمشاهدة النتيجة على الصاج الأصلي.',
      subtitleEn: 'Drag the handle to inspect the bare metal restoration.',
      beforeImageUrl: PROJECT_MEDIA_ASSETS[4].url,
      afterImageUrl: PROJECT_MEDIA_ASSETS[9].url,
      beforeLabelAr: 'قبل: طلاء وصدأ قديم',
      beforeLabelEn: 'Before: Old Paint & Rust',
      afterLabelAr: 'بعد: صاج أصلي نظيف',
      afterLabelEn: 'After: Clean Factory Metal',
      durationBadgeAr: '3 ساعات فقط',
      durationBadgeEn: '3 Hours',
      gaugeSpec: '85 µm · 0% Warping',
      isActive: true,
      sortOrder: beforeAfterPairs.length + 1,
    };
    setEditingPair(target);
  };

  const handleSavePair = async () => {
    if (!editingPair) return;
    setSavingPair(true);
    try {
      await saveBeforeAfterPair(editingPair);
      setEditingPair(null);
    } finally {
      setSavingPair(false);
    }
  };

  const handlePickMedia = (url: string) => {
    if (showMediaPicker === 'hero') {
      setConfigDraft((prev) => ({ ...prev, heroImageUrl: url }));
    } else if (showMediaPicker === 'service' && editingService) {
      setEditingService({ ...editingService, imageUrl: url });
    } else if (showMediaPicker === 'gallery' && editingGallery) {
      setEditingGallery({ ...editingGallery, imageUrl: url });
    } else if (showMediaPicker === 'pair_before' && editingPair) {
      setEditingPair({ ...editingPair, beforeImageUrl: url });
    } else if (showMediaPicker === 'pair_after' && editingPair) {
      setEditingPair({ ...editingPair, afterImageUrl: url });
    }
    setShowMediaPicker(null);
  };

  if (mode === 'pricing') {
    return (
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-lg font-bold text-white">إدارة الباقات والأسعار (جنيه مصري)</h2>
            <p className="text-xs text-neutral-400">
              أي تعديل هنا ينعكس فوراً في واجهة الموقع العربية والإنجليزية ونموذج الحجز والدفع الإلكتروني.
            </p>
          </div>
          <button
            type="button"
            onClick={() => openServiceEditor()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#F5B800] text-[#0E1014] text-xs font-bold hover:bg-[#ffd033] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة باقة جديدة</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {services.map((srv) => (
            <div
              key={srv.id}
              className="p-5 rounded-xl bg-[#171A21] border border-white/10 flex flex-col justify-between space-y-4"
            >
              <div className="flex items-start gap-4">
                <div className="w-24 h-20 rounded-lg overflow-hidden bg-[#0E1014] shrink-0 border border-white/10">
                  <MediaImage src={srv.imageUrl} alt={srv.title} className="w-full h-full object-cover" />
                </div>
                <div className="space-y-1 flex-1">
                  <div className="flex items-center gap-2 text-xs text-neutral-400">
                    <span className="text-[#F5B800] font-semibold">{srv.segment}</span>
                    <span>·</span>
                    <span>{srv.isActive ? 'ظاهرة بالموقع' : 'مخفية'}</span>
                  </div>
                  <h3 className="text-base font-bold text-white">{srv.title}</h3>
                  <div className="font-mono-num text-sm text-neutral-200">
                    {srv.priceMin.toLocaleString('en-US')} – {srv.priceMax.toLocaleString('en-US')} ج.م · عربون{' '}
                    {srv.depositAmount.toLocaleString('en-US')} ج.م
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 pt-3 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => openServiceEditor(srv)}
                  className="px-3.5 py-1.5 rounded-md bg-white/10 text-xs font-semibold text-white hover:bg-white/15 cursor-pointer"
                >
                  تعديل السعر والتفاصيل
                </button>
                <button
                  type="button"
                  onClick={() => removeService(srv.id)}
                  className="p-2 rounded-md bg-red-500/10 text-red-400 hover:bg-red-500/20 cursor-pointer"
                  title="حذف الباقة"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>

        {/* Service Editor Modal */}
        {editingService && (
          <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
            <div className="max-w-2xl w-full rounded-xl bg-[#171A21] border border-white/15 p-6 space-y-4 max-h-[90vh] overflow-y-auto">
              <h3 className="text-lg font-bold text-white">تعديل الباقة والأسعار</h3>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1">
                  <label className="text-xs text-neutral-400">عنوان الباقة (عربي)</label>
                  <input
                    type="text"
                    value={editingService.title}
                    onChange={(e) => setEditingService({ ...editingService, title: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-neutral-400">Package Title (English)</label>
                  <input
                    type="text"
                    dir="ltr"
                    value={editingService.titleEn || ''}
                    onChange={(e) => setEditingService({ ...editingService, titleEn: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white text-left"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-neutral-400">الفئة</label>
                  <select
                    value={editingService.segment}
                    onChange={(e) =>
                      setEditingService({ ...editingService, segment: e.target.value as ClientSegment })
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white"
                  >
                    <option value="B2B">مراكز سمكرة (B2B)</option>
                    <option value="B2C">أفراد وكلاسيك (B2C)</option>
                    <option value="CHASSIS">شاسيه وجنوط وموتور</option>
                    <option value="DEMO">تجربة مجانية (Demo)</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-neutral-400">مدة التنفيذ</label>
                  <input
                    type="text"
                    value={editingService.durationLabel}
                    onChange={(e) => setEditingService({ ...editingService, durationLabel: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-neutral-400">الحد الأدنى للسعر (ج.م)</label>
                  <input
                    type="number"
                    value={editingService.priceMin}
                    onChange={(e) => setEditingService({ ...editingService, priceMin: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 font-mono-num text-sm text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-neutral-400">الحد الأقصى للسعر (ج.م)</label>
                  <input
                    type="number"
                    value={editingService.priceMax}
                    onChange={(e) => setEditingService({ ...editingService, priceMax: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 font-mono-num text-sm text-white"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-xs text-neutral-400">عربون الحجز الإلكتروني (ج.م)</label>
                  <input
                    type="number"
                    value={editingService.depositAmount}
                    onChange={(e) => setEditingService({ ...editingService, depositAmount: Number(e.target.value) })}
                    className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 font-mono-num text-sm text-white"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs text-neutral-400">الوصف المختصر</label>
                <input
                  type="text"
                  value={editingService.subtitle}
                  onChange={(e) => setEditingService({ ...editingService, subtitle: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white"
                />
              </div>

              <div className="space-y-1">
                <label className="text-xs text-neutral-400">رابط الصورة أو اختر من مكتبة المشروع</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    dir="ltr"
                    value={editingService.imageUrl}
                    onChange={(e) => setEditingService({ ...editingService, imageUrl: e.target.value })}
                    className="flex-1 px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-xs font-mono-num text-white text-left"
                  />
                  <button
                    type="button"
                    onClick={() => setShowMediaPicker('service')}
                    className="px-3 py-2 rounded-lg bg-white/10 text-xs text-[#F5B800] font-semibold cursor-pointer"
                  >
                    اختيار صورة
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-xs text-neutral-400">المزايا (سطر لكل ميزة)</label>
                <textarea
                  rows={4}
                  value={featuresText}
                  onChange={(e) => setFeaturesText(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white"
                />
              </div>

              <div className="flex items-center gap-6 text-xs text-neutral-300">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingService.isActive}
                    onChange={(e) => setEditingService({ ...editingService, isActive: e.target.checked })}
                  />
                  <span>تفعيل الباقة بالموقع</span>
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editingService.isFeatured}
                    onChange={(e) => setEditingService({ ...editingService, isFeatured: e.target.checked })}
                  />
                  <span>تمييز كباقة رئيسية</span>
                </label>
              </div>

              <div className="flex justify-end gap-3 pt-2 border-t border-white/10">
                <button
                  type="button"
                  onClick={() => setEditingService(null)}
                  className="px-4 py-2 rounded-lg border border-white/15 text-xs text-neutral-300 cursor-pointer"
                >
                  إلغاء
                </button>
                <button
                  type="button"
                  onClick={handleSaveService}
                  disabled={savingService}
                  className="px-5 py-2 rounded-lg bg-[#F5B800] text-[#0E1014] text-xs font-bold cursor-pointer"
                >
                  {savingService ? 'جاري الحفظ...' : 'حفظ الباقة'}
                </button>
              </div>
            </div>
          </div>
        )}

        {showMediaPicker && (
          <MediaPickerModal onClose={() => setShowMediaPicker(null)} onSelect={handlePickMedia} />
        )}
      </div>
    );
  }

  // CMS, Before/After Pairs & Gallery Mode
  return (
    <div className="space-y-8">
      {/* Hero & Scarcity Bilingual Editor */}
      <div className="p-6 rounded-xl bg-[#171A21] border border-white/10 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div>
            <h2 className="text-base font-bold text-white">تحرير المحتوى ثنائي اللغة (العربية والإنجليزية)</h2>
            <p className="text-xs text-neutral-400">تعديل النصوص والصورة الرئيسية وحالة قائمة الانتظار</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleAutoTranslateEnglish}
              disabled={translatingEn}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 text-xs font-semibold text-[#F5B800] hover:bg-white/15 cursor-pointer"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>{translatingEn ? 'جاري الترجمة...' : 'ترجمة تلقائية للإنجليزية بـ AI'}</span>
            </button>
            <button
              type="button"
              onClick={handleSaveSiteConfig}
              disabled={savingConfig}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#F5B800] text-[#0E1014] text-xs font-bold hover:bg-[#ffd033] cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingConfig ? 'جاري الحفظ...' : savedConfig ? 'تم التحديث بالموقع' : 'حفظ ونشر المحتوى'}</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs text-neutral-400">اسم العلامة (عربي)</label>
            <input
              type="text"
              value={configDraft.brandName}
              onChange={(e) => setConfigDraft({ ...configDraft, brandName: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-neutral-400">Brand Name (English)</label>
            <input
              type="text"
              dir="ltr"
              value={configDraft.brandNameEn || ''}
              onChange={(e) => setConfigDraft({ ...configDraft, brandNameEn: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white text-left"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-neutral-400">العنوان الرئيسي (عربي)</label>
            <input
              type="text"
              value={configDraft.heroTitle}
              onChange={(e) => setConfigDraft({ ...configDraft, heroTitle: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-neutral-400">Hero Headline (English)</label>
            <input
              type="text"
              dir="ltr"
              value={configDraft.heroTitleEn || ''}
              onChange={(e) => setConfigDraft({ ...configDraft, heroTitleEn: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white text-left"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-neutral-400">النص الوصفي الرئيسي (عربي)</label>
            <textarea
              rows={2}
              value={configDraft.heroSubtitle}
              onChange={(e) => setConfigDraft({ ...configDraft, heroSubtitle: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-neutral-400">Hero Subtitle (English)</label>
            <textarea
              rows={2}
              dir="ltr"
              value={configDraft.heroSubtitleEn || ''}
              onChange={(e) => setConfigDraft({ ...configDraft, heroSubtitleEn: e.target.value })}
              className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white text-left"
            />
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-12 gap-4 items-center">
          <div className="md:col-span-8 space-y-1">
            <label className="text-xs text-neutral-400">الصورة الرئيسية للموقع</label>
            <div className="flex gap-2">
              <input
                type="text"
                dir="ltr"
                value={configDraft.heroImageUrl}
                onChange={(e) => setConfigDraft({ ...configDraft, heroImageUrl: e.target.value })}
                className="flex-1 px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-xs font-mono-num text-white text-left"
              />
              <button
                type="button"
                onClick={() => setShowMediaPicker('hero')}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 text-xs font-semibold text-[#F5B800] cursor-pointer"
              >
                <ImageIcon className="w-4 h-4" />
                <span>مكتبة صور المشروع</span>
              </button>
            </div>
          </div>
          <div className="md:col-span-4 aspect-[16/9] rounded-lg overflow-hidden border border-white/10 bg-[#0E1014]">
            <MediaImage src={configDraft.heroImageUrl} alt="معاينة الصورة الرئيسية" className="w-full h-full object-cover" />
          </div>
        </div>

        <div className="pt-4 border-t border-white/10 space-y-4">
          <label className="flex items-center gap-2.5 text-sm font-semibold text-white cursor-pointer">
            <input
              type="checkbox"
              checked={configDraft.isCurrentMonthFull}
              onChange={(e) => setConfigDraft({ ...configDraft, isCurrentMonthFull: e.target.checked })}
            />
            <span>تفعيل شريط الحصرية (جدول الشهر الحالي مكتمل 100% — فتح قائمة الانتظار)</span>
          </label>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs text-neutral-400">عنوان شريط الحصرية (عربي)</label>
              <input
                type="text"
                value={configDraft.scarcityTitle}
                onChange={(e) => setConfigDraft({ ...configDraft, scarcityTitle: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-neutral-400">Scarcity Bar Title (English)</label>
              <input
                type="text"
                dir="ltr"
                value={configDraft.scarcityTitleEn || ''}
                onChange={(e) => setConfigDraft({ ...configDraft, scarcityTitleEn: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white text-left"
              />
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Before & After Comparison Pairs Manager */}
      <div className="p-6 rounded-xl bg-[#171A21] border border-white/10 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <SlidersHorizontal className="w-5 h-5 text-[#F5B800]" />
            <div>
              <h2 className="text-base font-bold text-white">إدارة صور المقارنة التفاعلية (قبل وبعد)</h2>
              <p className="text-xs text-neutral-400">تعديل نماذج السحب والمقارنة الظاهرة في صدر المنصة</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => openPairEditor()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F5B800] text-[#0E1014] text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة مقارنة قبل/بعد</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {beforeAfterPairs.map((pair) => (
            <div key={pair.id} className="rounded-lg bg-[#0E1014] border border-white/10 overflow-hidden flex flex-col">
              <div className="grid grid-cols-2 gap-0.5 aspect-[16/9] bg-black">
                <MediaImage src={pair.beforeImageUrl} alt={pair.beforeLabelAr} className="w-full h-full object-cover" />
                <MediaImage src={pair.afterImageUrl} alt={pair.afterLabelAr} className="w-full h-full object-cover" />
              </div>
              <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between">
                <div>
                  <div className="text-[11px] font-mono-num text-[#F5B800]">{pair.gaugeSpec}</div>
                  <div className="text-sm font-bold text-white mt-0.5 line-clamp-2">{pair.titleAr}</div>
                </div>
                <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => openPairEditor(pair)}
                    className="px-3 py-1 rounded bg-white/10 text-xs text-white cursor-pointer"
                  >
                    تعديل
                  </button>
                  <button
                    type="button"
                    onClick={() => removeBeforeAfterPair(pair.id)}
                    className="p-1.5 rounded bg-red-500/10 text-red-400 cursor-pointer"
                    title="حذف"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Gallery Manager */}
      <div className="p-6 rounded-xl bg-[#171A21] border border-white/10 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div>
            <h2 className="text-base font-bold text-white">إدارة معرض الأعمال وصور الوحدة المتنقلة</h2>
            <p className="text-xs text-neutral-400">إضافة وتعديل وحذف صور الجنوط والموتور والشاسيهات والسيارات</p>
          </div>
          <button
            type="button"
            onClick={() => openGalleryEditor()}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#F5B800] text-[#0E1014] text-xs font-bold cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>إضافة صورة للمعرض</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {gallery.map((item) => (
            <div key={item.id} className="rounded-lg bg-[#0E1014] border border-white/10 overflow-hidden flex flex-col">
              <div className="aspect-[4/3] bg-black">
                <MediaImage src={item.imageUrl} alt={item.title} className="w-full h-full object-cover" />
              </div>
              <div className="p-3.5 space-y-2 flex-1 flex flex-col justify-between">
                <div>
                  <div className="text-[11px] font-mono-num text-[#F5B800]">
                    {item.carModel} · {item.metalGaugeUm}
                  </div>
                  <div className="text-sm font-bold text-white mt-0.5">{item.title}</div>
                </div>
                <div className="flex items-center justify-end gap-2 pt-2 border-t border-white/10">
                  <button
                    type="button"
                    onClick={() => openGalleryEditor(item)}
                    className="px-3 py-1 rounded bg-white/10 text-xs text-white cursor-pointer"
                  >
                    تعديل
                  </button>
                  <button
                    type="button"
                    onClick={() => removeGalleryItem(item.id)}
                    className="p-1.5 rounded bg-red-500/10 text-red-400 cursor-pointer"
                    title="حذف"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Before/After Editor Modal */}
      {editingPair && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="max-w-2xl w-full rounded-xl bg-[#171A21] border border-white/15 p-6 space-y-4 max-h-[90vh] overflow-y-auto">
            <h3 className="text-lg font-bold text-white">تعديل نموذج المقارنة التفاعلية (قبل / بعد)</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-neutral-400">العنوان (عربي)</label>
                <input
                  type="text"
                  value={editingPair.titleAr}
                  onChange={(e) => setEditingPair({ ...editingPair, titleAr: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-neutral-400">Title (English)</label>
                <input
                  type="text"
                  dir="ltr"
                  value={editingPair.titleEn}
                  onChange={(e) => setEditingPair({ ...editingPair, titleEn: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white text-left"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-neutral-400">صورة قبل (Before Image)</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    dir="ltr"
                    value={editingPair.beforeImageUrl}
                    onChange={(e) => setEditingPair({ ...editingPair, beforeImageUrl: e.target.value })}
                    className="flex-1 px-2.5 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-xs font-mono-num text-white text-left"
                  />
                  <button
                    type="button"
                    onClick={() => setShowMediaPicker('pair_before')}
                    className="px-2.5 py-2 rounded-lg bg-white/10 text-xs text-[#F5B800] font-semibold cursor-pointer"
                  >
                    اختيار
                  </button>
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-neutral-400">صورة بعد (After Image)</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    dir="ltr"
                    value={editingPair.afterImageUrl}
                    onChange={(e) => setEditingPair({ ...editingPair, afterImageUrl: e.target.value })}
                    className="flex-1 px-2.5 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-xs font-mono-num text-white text-left"
                  />
                  <button
                    type="button"
                    onClick={() => setShowMediaPicker('pair_after')}
                    className="px-2.5 py-2 rounded-lg bg-white/10 text-xs text-[#F5B800] font-semibold cursor-pointer"
                  >
                    اختيار
                  </button>
                </div>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-neutral-400">شارة "قبل" (عربي)</label>
                <input
                  type="text"
                  value={editingPair.beforeLabelAr}
                  onChange={(e) => setEditingPair({ ...editingPair, beforeLabelAr: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-xs text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-neutral-400">شارة "بعد" (عربي)</label>
                <input
                  type="text"
                  value={editingPair.afterLabelAr}
                  onChange={(e) => setEditingPair({ ...editingPair, afterLabelAr: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-xs text-white"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => setEditingPair(null)}
                className="px-4 py-2 rounded-lg border border-white/15 text-xs text-neutral-300 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleSavePair}
                disabled={savingPair}
                className="px-5 py-2 rounded-lg bg-[#F5B800] text-[#0E1014] text-xs font-bold cursor-pointer"
              >
                {savingPair ? 'جاري الحفظ...' : 'حفظ المقارنة'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Gallery Editor Modal */}
      {editingGallery && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="max-w-xl w-full rounded-xl bg-[#171A21] border border-white/15 p-6 space-y-4">
            <h3 className="text-lg font-bold text-white">تعديل عنصر المعرض</h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs text-neutral-400">العنوان (عربي)</label>
                <input
                  type="text"
                  value={editingGallery.title}
                  onChange={(e) => setEditingGallery({ ...editingGallery, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-neutral-400">Title (English)</label>
                <input
                  type="text"
                  dir="ltr"
                  value={editingGallery.titleEn || ''}
                  onChange={(e) => setEditingGallery({ ...editingGallery, titleEn: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white text-left"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs text-neutral-400">التصنيف</label>
                <select
                  value={editingGallery.category}
                  onChange={(e) =>
                    setEditingGallery({ ...editingGallery, category: e.target.value as GalleryCategory })
                  }
                  className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white"
                >
                  <option value="specialized">الجنوط والموتور</option>
                  <option value="classic">كلاسيك</option>
                  <option value="modern">سيارات حديثة</option>
                  <option value="chassis">الشاسيه والموتوسيكلات</option>
                  <option value="equipment">الوحدة المتنقلة</option>
                </select>
              </div>
              <div className="space-y-1">
                <label className="text-xs text-neutral-400">موديل السيارة / الوحدة</label>
                <input
                  type="text"
                  value={editingGallery.carModel}
                  onChange={(e) => setEditingGallery({ ...editingGallery, carModel: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-neutral-400">الصورة</label>
              <div className="flex gap-2">
                <input
                  type="text"
                  dir="ltr"
                  value={editingGallery.imageUrl}
                  onChange={(e) => setEditingGallery({ ...editingGallery, imageUrl: e.target.value })}
                  className="flex-1 px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-xs font-mono-num text-white text-left"
                />
                <button
                  type="button"
                  onClick={() => setShowMediaPicker('gallery')}
                  className="px-3 py-2 rounded-lg bg-white/10 text-xs text-[#F5B800] font-semibold cursor-pointer"
                >
                  اختيار صورة
                </button>
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-neutral-400">الملخص الفني</label>
              <textarea
                rows={2}
                value={editingGallery.summary}
                onChange={(e) => setEditingGallery({ ...editingGallery, summary: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2 border-t border-white/10">
              <button
                type="button"
                onClick={() => setEditingGallery(null)}
                className="px-4 py-2 rounded-lg border border-white/15 text-xs text-neutral-300 cursor-pointer"
              >
                إلغاء
              </button>
              <button
                type="button"
                onClick={handleSaveGallery}
                disabled={savingGallery}
                className="px-5 py-2 rounded-lg bg-[#F5B800] text-[#0E1014] text-xs font-bold cursor-pointer"
              >
                {savingGallery ? 'جاري الحفظ...' : 'حفظ العنصر'}
              </button>
            </div>
          </div>
        </div>
      )}

      {showMediaPicker && (
        <MediaPickerModal onClose={() => setShowMediaPicker(null)} onSelect={handlePickMedia} />
      )}
    </div>
  );
}

function MediaPickerModal({
  onClose,
  onSelect,
}: {
  onClose: () => void;
  onSelect: (url: string) => void;
}) {
  return (
    <div className="fixed inset-0 z-[60] bg-black/80 flex items-center justify-center p-4" onClick={onClose}>
      <div
        className="max-w-4xl w-full rounded-xl bg-[#171A21] border border-white/15 p-6 space-y-4 max-h-[85vh] overflow-y-auto"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-3">
          <h4 className="text-base font-bold text-white">اختر من مكتبة صور المشروع الموثقة ({PROJECT_MEDIA_ASSETS.length})</h4>
          <button type="button" onClick={onClose} className="text-xs text-neutral-400 hover:text-white cursor-pointer">
            إغلاق
          </button>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-3">
          {PROJECT_MEDIA_ASSETS.map((asset) => (
            <button
              key={asset.url}
              type="button"
              onClick={() => onSelect(asset.url)}
              className="text-right rounded-lg bg-[#0E1014] border border-white/10 hover:border-[#F5B800] overflow-hidden cursor-pointer flex flex-col"
            >
              <div className="aspect-[16/10] w-full">
                <MediaImage src={asset.url} alt={asset.label} className="w-full h-full object-cover" />
              </div>
              <div className="p-2 text-[11px] text-neutral-200 line-clamp-2">{asset.label}</div>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
