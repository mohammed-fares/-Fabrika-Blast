import React, { useRef, useState } from 'react';
import {
  Camera,
  Car,
  Film,
  Loader2,
  Paintbrush,
  Sparkles,
  Upload,
  Video,
  Wrench,
} from 'lucide-react';
import { getApiUrl, resolveAssetUrl } from '../lib/apiBase';
import {
  BeforeAfterPair,
  Language,
  SimulationSubjectType,
  SimulationTargetMode,
} from '../types/platform';
import { BeforeAfterSlider } from './BeforeAfterSlider';

interface CustomerMediaSimulatorProps {
  language: Language;
  onBookWithSimulation: (summaryNote: string, subjectType: SimulationSubjectType) => void;
}

const PAINT_SWATCHES = [
  { id: 'obsidian', nameAr: 'أسود ميتاليك لامع', nameEn: 'Obsidian Metallic Black', hex: '#14171C' },
  { id: 'nardo', nameAr: 'رمادي ناردو الرياضي', nameEn: 'Nardo Grey Gloss', hex: '#6B7280' },
  { id: 'crimson', nameAr: 'أحمر فيراري لامع', nameEn: 'Rosso Corsa Red', hex: '#B91C1C' },
  { id: 'pearl', nameAr: 'أبيض لؤلؤي فابريكا', nameEn: 'Pearl Factory White', hex: '#F3F4F6' },
  { id: 'emerald', nameAr: 'أخضر كلاسيك بريطاني', nameEn: 'British Racing Green', hex: '#064E3B' },
  { id: 'gold', nameAr: 'برونزي / ذهبي للجنوط', nameEn: 'Satin Bronze / Gold Alloy', hex: '#D97706' },
];

export function CustomerMediaSimulator({
  language,
  onBookWithSimulation,
}: CustomerMediaSimulatorProps) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);

  const [subjectType, setSubjectType] = useState<SimulationSubjectType>('full_car');
  const [targetMode, setTargetMode] = useState<SimulationTargetMode>('bare_metal');
  const [selectedColor, setSelectedColor] = useState(PAINT_SWATCHES[0]);
  const [partDescription, setPartDescription] = useState('');

  const [mediaKind, setMediaKind] = useState<'image' | 'video' | null>(null);
  const [videoObjectUrl, setVideoObjectUrl] = useState('');
  const [videoDuration, setVideoDuration] = useState(0);
  const [videoTime, setVideoTime] = useState(0);

  const [capturedFrameUrl, setCapturedFrameUrl] = useState('');
  const [afterImageUrl, setAfterImageUrl] = useState('');
  const [afterVideoUrl, setAfterVideoUrl] = useState('');
  const [generateVideo, setGenerateVideo] = useState(false);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const compressImageToJpeg = (imgSource: HTMLImageElement | HTMLVideoElement, srcW: number, srcH: number): string => {
    const maxDim = 1152;
    const scale = Math.min(1, maxDim / Math.max(srcW, srcH));
    const w = Math.max(64, Math.round(srcW * scale));
    const h = Math.max(64, Math.round(srcH * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return '';
    ctx.drawImage(imgSource, 0, 0, w, h);
    return canvas.toDataURL('image/jpeg', 0.88);
  };

  const captureCurrentVideoFrame = () => {
    const vid = videoRef.current;
    if (!vid || !vid.videoWidth || !vid.videoHeight) return;
    const frameUrl = compressImageToJpeg(vid, vid.videoWidth, vid.videoHeight);
    if (frameUrl) {
      setCapturedFrameUrl(frameUrl);
      setAfterImageUrl('');
      setAfterVideoUrl('');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    setAfterImageUrl('');
    setAfterVideoUrl('');

    if (videoObjectUrl) {
      URL.revokeObjectURL(videoObjectUrl);
      setVideoObjectUrl('');
    }

    if (file.type.startsWith('video/')) {
      const url = URL.createObjectURL(file);
      setMediaKind('video');
      setVideoObjectUrl(url);
      setCapturedFrameUrl('');
    } else if (file.type.startsWith('image/')) {
      setMediaKind('image');
      const reader = new FileReader();
      reader.onload = () => {
        const img = new Image();
        img.onload = () => {
          const compressed = compressImageToJpeg(img, img.naturalWidth, img.naturalHeight);
          setCapturedFrameUrl(compressed);
        };
        img.src = String(reader.result || '');
      };
      reader.readAsDataURL(file);
    } else {
      setError(
        language === 'en'
          ? 'Please select a valid video (MP4/MOV) or photo (JPG/PNG).'
          : 'يرجى اختيار ملف فيديو (MP4/MOV) أو صورة (JPG/PNG) صالحة.'
      );
    }
  };

  const loadSampleAsset = async (url: string, type: SimulationSubjectType, partHint: string) => {
    setError('');
    setAfterImageUrl('');
    setAfterVideoUrl('');
    setMediaKind('image');
    setSubjectType(type);
    setPartDescription(partHint);
    if (videoObjectUrl) {
      URL.revokeObjectURL(videoObjectUrl);
      setVideoObjectUrl('');
    }
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        setCapturedFrameUrl(compressImageToJpeg(img, img.naturalWidth, img.naturalHeight));
      };
      img.src = resolveAssetUrl(url);
    } catch {
      setError(language === 'en' ? 'Failed to load sample.' : 'تعذر تحميل النموذج التجريبي.');
    }
  };

  const handleSimulate = async () => {
    if (!capturedFrameUrl) {
      setError(
        language === 'en'
          ? 'Upload a car/part video or photo first.'
          : 'ارفع فيديو أو صورة للسيارة أو للقطعة أولاً لتشغيل المعاينة.'
      );
      return;
    }

    setLoading(true);
    setError('');
    setAfterVideoUrl('');

    try {
      const resp = await fetch(getApiUrl('/api/public/simulate-after'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          imageBase64: capturedFrameUrl,
          mimeType: 'image/jpeg',
          subjectType,
          targetMode,
          paintColor: language === 'en' ? selectedColor.nameEn : selectedColor.nameEn,
          partDescription,
          generateVideo,
        }),
      });

      const data = (await resp.json()) as {
        afterImageUrl?: string;
        afterVideoUrl?: string;
        error?: string;
      };

      if (!resp.ok || !data.afterImageUrl) {
        throw new Error(data.error || 'Simulation failed.');
      }

      setAfterImageUrl(data.afterImageUrl);
      if (data.afterVideoUrl) setAfterVideoUrl(data.afterVideoUrl);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : language === 'en'
          ? 'Could not generate preview.'
          : 'تعذر توليد المعاينة، يرجى المحاولة مجدداً.'
      );
    } finally {
      setLoading(false);
    }
  };

  const targetModeLabels: Record<SimulationTargetMode, { ar: string; en: string }> = {
    bare_metal: {
      ar: 'صاج الفابريكا الأصلي (85 µm) بعد السفع',
      en: 'Bare 85 µm Factory Steel (Post-Blast)',
    },
    primer_72h: {
      ar: 'برايمر إيبوكسي عازل + حماية 72 ساعة',
      en: '2K Epoxy Seal + 72h Flash-Rust Shield',
    },
    gloss_paint: {
      ar: 'بعد الرش والدهان فرن (لون كامل)',
      en: 'After Oven-Baked Gloss Paint Finish',
    },
    powder_coat: {
      ar: 'باودر كوت / تجديد قطعة كاملة',
      en: 'Powder Coat / Single Part Restoration',
    },
  };

  const simulatedPair: BeforeAfterPair | null =
    capturedFrameUrl && afterImageUrl
      ? {
          id: 'customer-sim-preview',
          titleAr: 'معاينة سيارتك / قطعتك قبل وبعد التنفيذ',
          titleEn: 'Your Vehicle / Part Before & After Preview',
          subtitleAr: 'محاكاة بصرية بالذكاء الاصطناعي مطابقة لنفس زاوية التصوير.',
          subtitleEn: 'AI visual simulation aligned to your exact camera angle.',
          beforeImageUrl: capturedFrameUrl,
          afterImageUrl,
          beforeLabelAr: 'الحالة الحالية (فيديو/صورة العميل)',
          beforeLabelEn: 'Current Condition (Uploaded)',
          afterLabelAr: targetModeLabels[targetMode].ar,
          afterLabelEn: targetModeLabels[targetMode].en,
          durationBadgeAr: 'محاكاة التنفيذ الفعلي',
          durationBadgeEn: 'Live Execution Preview',
          gaugeSpec: targetMode === 'bare_metal' ? '85 µm · Pure Metal' : selectedColor.nameEn,
          isActive: true,
          sortOrder: 0,
        }
      : null;

  return (
    <section id="simulator" className="py-16 md:py-24 border-b border-white/10 bg-[#0E1014]">
      <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-8">
        <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
          <div className="space-y-2 max-w-3xl">
            <div className="text-xs font-semibold text-[#F5B800] inline-flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5" />
              <span>
                {language === 'en'
                  ? 'AI Video & Photo Visualizer — Preview Before Booking'
                  : 'محاكي الذكاء الاصطناعي التفاعلي — شاهد سيارتك أو قطعتك بعد الرش والسفع'}
              </span>
            </div>
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-white" style={{ textWrap: 'balance' }}>
              {language === 'en'
                ? 'Upload a Video or Photo of Your Car or Single Part — See the Final Result Instantly'
                : 'صوّر فيديو كامل لسيارتك أو صورة لأي قطعة وارفعها لترى شكلها بعد السفع أو الرش'}
            </h2>
            <p className="text-sm text-neutral-300 leading-relaxed">
              {language === 'en'
                ? 'Capture a 360° walkaround video or a photo of any rim, caliper, fender, or engine bay, choose bare metal or custom paint, and slide Before vs. After as if your car already left our bay.'
                : 'سواء رفعت فيديو كامل حول السيارة أو فيديو/صورة لقطعة واحدة (جنط، كليبر، باب، رفرف، حوض موتور)، يقوم النظام باستخراج اللقطة وتحويلها فوراً للوضع بعد السفع الرطب أو بعد الرش والدهان في مؤشر قبل وبعد تفاعلي.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() =>
                loadSampleAsset('/assets/aistudio/image_d77aa4e3_b97f2867.jpg', 'full_car', 'Mercedes W123 Body')
              }
              className="px-3 py-1.5 rounded-lg border border-white/15 bg-[#171A21] text-xs text-neutral-300 hover:border-[#F5B800] cursor-pointer"
            >
              {language === 'en' ? 'Sample: Full Car' : 'نموذج: سيارة كاملة'}
            </button>
            <button
              type="button"
              onClick={() =>
                loadSampleAsset('/assets/aistudio/image_2e4de1f_5adc82e8.jpg', 'single_part', 'Alloy Rim & Brake Caliper')
              }
              className="px-3 py-1.5 rounded-lg border border-white/15 bg-[#171A21] text-xs text-neutral-300 hover:border-[#F5B800] cursor-pointer"
            >
              {language === 'en' ? 'Sample: Rim & Caliper' : 'نموذج: جنط وكليبر'}
            </button>
            <button
              type="button"
              onClick={() =>
                loadSampleAsset('/assets/aistudio/image_8b17f024_d44120c6.jpg', 'single_part', 'Engine Block')
              }
              className="px-3 py-1.5 rounded-lg border border-white/15 bg-[#171A21] text-xs text-neutral-300 hover:border-[#F5B800] cursor-pointer"
            >
              {language === 'en' ? 'Sample: Engine Bay' : 'نموذج: حوض موتور'}
            </button>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left/Right Controls Panel */}
          <div className="lg:col-span-5 rounded-xl bg-[#171A21] border border-white/10 p-5 sm:p-6 space-y-5">
            {/* Subject Type Toggle */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-neutral-300">
                {language === 'en' ? '1. What did you capture?' : '1. نوع التصوير المرفوع'}
              </label>
              <div className="grid grid-cols-2 gap-2 p-1 rounded-lg bg-[#0E1014] border border-white/10">
                <button
                  type="button"
                  onClick={() => setSubjectType('full_car')}
                  className={`py-2.5 px-3 rounded-md text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    subjectType === 'full_car'
                      ? 'bg-[#F5B800] text-[#0E1014]'
                      : 'text-neutral-300 hover:text-white'
                  }`}
                >
                  <Car className="w-4 h-4" />
                  <span>{language === 'en' ? 'Full Vehicle' : 'سيارة كاملة'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setSubjectType('single_part')}
                  className={`py-2.5 px-3 rounded-md text-xs font-bold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
                    subjectType === 'single_part'
                      ? 'bg-[#F5B800] text-[#0E1014]'
                      : 'text-neutral-300 hover:text-white'
                  }`}
                >
                  <Wrench className="w-4 h-4" />
                  <span>{language === 'en' ? 'Single Part' : 'قطعة محددة'}</span>
                </button>
              </div>
            </div>

            {subjectType === 'single_part' && (
              <div className="space-y-1.5">
                <label className="block text-xs font-semibold text-neutral-300">
                  {language === 'en' ? 'Part Name (Optional)' : 'اسم القطعة (مثال: جنط ألومنيوم، رفرف أمامي، بلوك موتور)'}
                </label>
                <input
                  type="text"
                  maxLength={100}
                  value={partDescription}
                  onChange={(e) => setPartDescription(e.target.value)}
                  placeholder={language === 'en' ? 'e.g. Alloy wheel, fender, valve cover' : 'مثال: جنط 18 / رفرف / كليبر / حوض موتور'}
                  className="w-full px-3.5 py-2.5 rounded-lg bg-[#0E1014] border border-white/15 text-xs sm:text-sm text-white focus:outline-none focus:border-[#F5B800]"
                />
              </div>
            )}

            {/* Video / Image Uploader */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-neutral-300">
                {language === 'en'
                  ? '2. Upload Video or Photo from Phone'
                  : '2. ارفع فيديو (كامل أو لقطعة) أو صورة مباشرة'}
              </label>

              <input
                ref={fileInputRef}
                type="file"
                accept="video/*,image/*"
                onChange={handleFileChange}
                className="hidden"
              />

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-full p-5 rounded-xl border-2 border-dashed border-[#F5B800]/45 bg-[#0E1014] hover:border-[#F5B800] transition-colors flex flex-col items-center justify-center gap-2 text-center cursor-pointer"
              >
                <div className="w-11 h-11 rounded-full bg-[#F5B800]/15 text-[#F5B800] flex items-center justify-center">
                  <Upload className="w-5 h-5" />
                </div>
                <div className="text-xs sm:text-sm font-bold text-white">
                  {language === 'en'
                    ? 'Tap to Upload Car Video or Part Photo'
                    : 'اضغط لرفع فيديو السيارة بالكامل أو صورة القطعة'}
                </div>
                <div className="text-[11px] text-neutral-400">
                  {language === 'en'
                    ? 'Supports MP4, MOV, WebM videos & JPG, PNG photos'
                    : 'يدعم فيديوهات الهاتف MP4 / MOV / WebM والصور JPG / PNG'}
                </div>
              </button>

              {/* Video Scrubber if user uploaded a video */}
              {mediaKind === 'video' && videoObjectUrl && (
                <div className="p-3 rounded-lg bg-[#0E1014] border border-white/10 space-y-2.5">
                  <div className="flex items-center justify-between text-xs text-[#F5B800] font-semibold">
                    <span className="inline-flex items-center gap-1.5">
                      <Film className="w-3.5 h-3.5" />
                      {language === 'en' ? 'Select Video Angle / Frame' : 'حرّك الفيديو لاختيار أفضل زاوية للمعاينة'}
                    </span>
                    <span className="font-mono-num">{videoTime.toFixed(1)}s / {videoDuration.toFixed(1)}s</span>
                  </div>
                  <video
                    ref={videoRef}
                    src={videoObjectUrl}
                    controls
                    muted
                    playsInline
                    onLoadedMetadata={(ev) => {
                      const v = ev.currentTarget;
                      setVideoDuration(v.duration || 0);
                      v.currentTime = Math.min(0.6, (v.duration || 1) * 0.2);
                    }}
                    onSeeked={captureCurrentVideoFrame}
                    onLoadedData={captureCurrentVideoFrame}
                    onTimeUpdate={(ev) => setVideoTime(ev.currentTarget.currentTime)}
                    className="w-full rounded-lg max-h-48 bg-black object-contain"
                  />
                  <button
                    type="button"
                    onClick={captureCurrentVideoFrame}
                    className="w-full py-2 px-3 rounded-lg bg-white/10 hover:bg-white/15 text-xs font-semibold text-white inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Camera className="w-3.5 h-3.5 text-[#F5B800]" />
                    <span>
                      {language === 'en' ? 'Use This Video Frame for AI Preview' : 'اعتماد اللقطة الحالية من الفيديو للمعاينة'}
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* Target Finish Mode */}
            <div className="space-y-2">
              <label className="block text-xs font-bold text-neutral-300">
                {language === 'en' ? '3. Choose Target Post-Execution State' : '3. الحالة المطلوب رؤيتها بعد التنفيذ'}
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {(Object.keys(targetModeLabels) as SimulationTargetMode[]).map((modeKey) => (
                  <button
                    key={modeKey}
                    type="button"
                    onClick={() => setTargetMode(modeKey)}
                    className={`p-2.5 rounded-lg border text-xs font-semibold ${
                      language === 'en' ? 'text-left' : 'text-right'
                    } transition-colors cursor-pointer ${
                      targetMode === modeKey
                        ? 'bg-[#F5B800]/15 border-[#F5B800] text-white'
                        : 'bg-[#0E1014] border-white/10 text-neutral-300 hover:border-white/25'
                    }`}
                  >
                    {language === 'en' ? targetModeLabels[modeKey].en : targetModeLabels[modeKey].ar}
                  </button>
                ))}
              </div>
            </div>

            {(targetMode === 'gloss_paint' || targetMode === 'powder_coat') && (
              <div className="space-y-2">
                <label className="text-xs font-semibold text-neutral-300 inline-flex items-center gap-1.5">
                  <Paintbrush className="w-3.5 h-3.5 text-[#F5B800]" />
                  <span>{language === 'en' ? 'Select Finish Color' : 'اختر لون الرش النهائي'}</span>
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {PAINT_SWATCHES.map((sw) => (
                    <button
                      key={sw.id}
                      type="button"
                      onClick={() => setSelectedColor(sw)}
                      className={`p-2 rounded-lg border flex items-center gap-2 text-[11px] cursor-pointer ${
                        selectedColor.id === sw.id
                          ? 'border-[#F5B800] bg-[#F5B800]/10 text-white font-bold'
                          : 'border-white/10 bg-[#0E1014] text-neutral-300'
                      }`}
                    >
                      <span
                        className="w-4 h-4 rounded-full border border-white/30 shrink-0"
                        style={{ backgroundColor: sw.hex }}
                      />
                      <span className="truncate">{language === 'en' ? sw.nameEn : sw.nameAr}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            <label className="flex items-center gap-2.5 text-xs text-neutral-300 cursor-pointer pt-1">
              <input
                type="checkbox"
                checked={generateVideo}
                onChange={(e) => setGenerateVideo(e.target.checked)}
                className="accent-[#F5B800] w-4 h-4"
              />
              <Video className="w-4 h-4 text-[#F5B800] shrink-0" />
              <span>
                {language === 'en'
                  ? 'Also generate a 5s AI transformation video clip (slower)'
                  : 'توليد فيديو قصير (5 ثوانٍ) يوضح لحظة التحول بجانب المقارنة التفاعلية'}
              </span>
            </label>

            {error && (
              <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
                {error}
              </div>
            )}

            <button
              type="button"
              onClick={handleSimulate}
              disabled={loading || !capturedFrameUrl}
              className="w-full py-3.5 px-5 rounded-lg bg-[#F5B800] text-[#0E1014] font-bold text-sm hover:bg-[#ffd033] disabled:opacity-50 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>
                {loading
                  ? language === 'en'
                    ? 'Generating After-Execution Preview...'
                    : 'جاري معالجة اللقطة وعرض النتيجة بعد التنفيذ...'
                  : language === 'en'
                  ? 'Preview After Blasting / Paint'
                  : 'اعرض النتيجة بعد السفع والرش (قبل وبعد)'}
              </span>
            </button>
          </div>

          {/* Interactive Comparison Viewer */}
          <div className="lg:col-span-7 rounded-xl bg-[#171A21] border border-white/10 p-5 sm:p-6 space-y-5">
            {simulatedPair ? (
              <>
                <BeforeAfterSlider pair={simulatedPair} language={language} />

                {afterVideoUrl && (
                  <div className="space-y-2 pt-2 border-t border-white/10">
                    <div className="text-xs font-bold text-[#F5B800]">
                      {language === 'en'
                        ? 'AI Video Transformation Clip'
                        : 'فيديو المحاكاة بالذكاء الاصطناعي — قبل وبعد التنفيذ'}
                    </div>
                    <video
                      src={afterVideoUrl}
                      controls
                      autoPlay
                      loop
                      playsInline
                      className="w-full rounded-lg border border-white/10 bg-black aspect-video"
                    />
                  </div>
                )}

                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-2 border-t border-white/10">
                  <div className="text-xs text-neutral-300">
                    {language === 'en'
                      ? 'Satisfied with the simulated result? Lock in your appointment on-site.'
                      : 'عجبتك النتيجة؟ احجز تنفيذ نفس المعالجة على سيارتك أو قطعتك في موقعك.'}
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onBookWithSimulation(
                        `معاينة AI: ${
                          language === 'en'
                            ? targetModeLabels[targetMode].en
                            : targetModeLabels[targetMode].ar
                        }${partDescription ? ` — القطعة: ${partDescription}` : ''}`,
                        subjectType
                      )
                    }
                    className="px-5 py-2.5 rounded-lg bg-[#F5B800] text-[#0E1014] text-xs font-bold hover:bg-[#ffd033] whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {language === 'en' ? 'Book This Restoration Now' : 'احجز تنفيذ هذه الحالة الآن'}
                  </button>
                </div>
              </>
            ) : capturedFrameUrl ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between text-xs text-neutral-300">
                  <span className="font-bold text-[#F5B800]">
                    {language === 'en' ? 'Captured Frame Ready' : 'تم التقاط الصورة / إطار الفيديو بنجاح'}
                  </span>
                  <span>
                    {language === 'en'
                      ? 'Choose finish mode and click Preview'
                      : 'اختر الحالة المطلوبة واضغط زر المعاينة'}
                  </span>
                </div>
                <div className="aspect-[16/9] rounded-xl overflow-hidden border border-white/15 bg-[#0E1014]">
                  <img
                    src={capturedFrameUrl}
                    alt="Uploaded vehicle frame"
                    className="w-full h-full object-contain"
                  />
                </div>
              </div>
            ) : (
              <div className="aspect-[16/9] rounded-xl border border-dashed border-white/15 bg-[#0E1014] flex flex-col items-center justify-center p-8 text-center space-y-3">
                <div className="w-14 h-14 rounded-full bg-[#171A21] border border-white/10 flex items-center justify-center text-[#F5B800]">
                  <Camera className="w-7 h-7" />
                </div>
                <h3 className="text-base sm:text-lg font-bold text-white">
                  {language === 'en'
                    ? 'Interactive Before & After AI Preview Bay'
                    : 'منصة المعاينة المباشرة قبل وبعد السفع أو الرش'}
                </h3>
                <p className="text-xs sm:text-sm text-neutral-400 max-w-md leading-relaxed">
                  {language === 'en'
                    ? 'Upload a full vehicle video or a photo of any car part on the right, or select one of the quick sample buttons above to test the slider.'
                    : 'ارفع فيديو كامل للسيارة أو صورة لقطعة محددة (جنط، كليبر، باب، حوض موتور)، وسيعرض لك المؤشر شكلها النهائي وكأنها خرجت للتو من السفع الرطب أو فرن الدهان.'}
                </p>
              </div>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
