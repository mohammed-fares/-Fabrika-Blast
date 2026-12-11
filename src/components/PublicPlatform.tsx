import React, { useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  Check,
  Copy,
  CreditCard,
  ExternalLink,
  Globe2,
  Lock,
  MapPin,
  MessageCircle,
  Phone,
  Shield,
  SlidersHorizontal,
  X,
} from 'lucide-react';
import { usePlatform } from '../context/PlatformContext';
import { pickText, UI_COPY } from '../data/i18n';
import { getApiUrl } from '../lib/apiBase';
import {
  GalleryCategory,
  GalleryItem,
  PaymentMethodId,
  ServicePackage,
  SimulationSubjectType,
} from '../types/platform';
import { BeforeAfterSlider } from './BeforeAfterSlider';
import { CustomerMediaSimulator } from './CustomerMediaSimulator';
import { MediaImage } from './MediaImage';
import { Navbar } from './Navbar';

interface PublicPlatformProps {
  onOpenAdmin: () => void;
}

interface CheckoutReceipt {
  referenceCode: string;
  bookingId: string;
  serviceTitle: string;
  vehicleModel: string;
  area: string;
  paymentMethod: PaymentMethodId;
  paymentReference: string;
  depositAmountEgp: number;
  instructions: string;
  redirectUrl?: string;
}

const PAYMENT_LABELS: Record<
  PaymentMethodId,
  { arTitle: string; arSub: string; enTitle: string; enSub: string }
> = {
  instapay: {
    arTitle: 'إنستاباي (InstaPay)',
    arSub: 'تحويل فوري بدون رسوم',
    enTitle: 'InstaPay Instant Transfer',
    enSub: 'Zero-fee local bank transfer',
  },
  vodafone_cash: {
    arTitle: 'فودافون كاش / المحافظ الإلكترونية',
    arSub: 'تأكيد فوري عبر لقطة الشاشة',
    enTitle: 'Vodafone Cash / Mobile Wallet',
    enSub: 'Instant screenshot verification',
  },
  fawry: {
    arTitle: 'فوري باي (Fawry)',
    arSub: 'كود سداد موحد في أي ماكينة فوري',
    enTitle: 'Fawry Pay Reference',
    enSub: 'Pay at any Fawry POS kiosk',
  },
  card: {
    arTitle: 'بطاقة بنكية (Visa / Mastercard)',
    arSub: 'بوابة الدفع الإلكتروني Paymob',
    enTitle: 'Bank Card (Visa / Mastercard)',
    enSub: 'Paymob Online Gateway',
  },
  cash_on_site: {
    arTitle: 'الدفع عند المعاينة والتسليم',
    arSub: 'كاش أو شبكة داخل الورشة',
    enTitle: 'Cash / POS on Arrival',
    enSub: 'Pay at workshop upon inspection',
  },
};

const COMPARISON_ROWS = {
  ar: [
    {
      criterion: 'زمن تقشير السيارة بالكامل',
      fabrika: '3 ساعات فقط داخل الورشة أو موقعك',
      traditional: '5 إلى 7 أيام عمل وتعطيل للورشة',
    },
    {
      criterion: 'سُمك صاج الفابريكا الأصلي',
      fabrika: 'محفوظ 100% (مقياس 85 µm بدون تآكل)',
      traditional: 'تآكل وتجريح عميق من قرص الصاروخ',
    },
    {
      criterion: 'حرارة الاحتكاك وتمويج الصاج',
      fabrika: 'صفر حرارة — الماء يمتص الاحتكاك لحظياً',
      traditional: 'حرارة عالية تسبب تمويج وترييح الصاج',
    },
    {
      criterion: 'الغبار والتلوث داخل المركز',
      fabrika: 'كتم 90% من الغبار + مشمّع تجميع مخلفات',
      traditional: 'سحب غبار ضارة تلوث الورشة والدهان',
    },
    {
      criterion: 'الحماية من الصدأ بعد التقشير',
      fabrika: 'مانع صدأ مدمج يحمي المعدن 72 ساعة',
      traditional: 'صدأ لحظي خلال ساعات من الرطوبة',
    },
  ],
  en: [
    {
      criterion: 'Full Vehicle Strip Turnaround',
      fabrika: '3 Hours Total on-site at your shop',
      traditional: '5–7 Days tying up workshop bays',
    },
    {
      criterion: 'Factory Metal Thickness',
      fabrika: '100% Preserved (85 µm Digital Verified)',
      traditional: 'Thinned steel & deep grinder gouges',
    },
    {
      criterion: 'Heat & Panel Warping',
      fabrika: 'Zero Heat — Water absorbs friction instantly',
      traditional: 'High friction heat warps flat body panels',
    },
    {
      criterion: 'Workshop Dust & Contamination',
      fabrika: '90% Dust Suppressed + Full Tarp Containment',
      traditional: 'Toxic airborne clouds ruin nearby paint jobs',
    },
    {
      criterion: 'Post-Strip Corrosion Protection',
      fabrika: 'Built-in 72-Hour Flash-Rust Inhibitor',
      traditional: 'Immediate flash rusting within hours',
    },
  ],
};

const WORKFLOW_STAGES = {
  ar: [
    {
      step: '01',
      duration: '20 دقيقة',
      title: 'الوصول وتأمين الموقع',
      desc: 'تثبيت المقطورة على مسافة 5–10 أمتار بأرجل التثبيت وفرد مشمّع سميك أسفل السيارة لتجميع المخلفات.',
    },
    {
      step: '02',
      duration: '45 دقيقة',
      title: 'التغطية والعزل الاحترافي',
      desc: 'تغطية الزجاج بالكرتون والشريط الأزرق المقاوم للماء وعزل الفوانيس والحساسات وحوض الموتور والإطارات.',
    },
    {
      step: '03',
      duration: '2.5 ساعة',
      title: 'السفع الرطب والتقشير الدقيق',
      desc: 'ضبط التشغيل عند 6.5 بار وتوجيه فوهة كربيد التنجستن بزاوية 45 درجة لإزالة الطلاء والمعجون حتى الصاج النظيف.',
    },
    {
      step: '04',
      duration: '30 دقيقة',
      title: 'الشطف والقياس ومحضر التسليم',
      desc: 'شطف بالماء ومانع الصدأ، تجفيف بالهواء المضغوط، فحص السُمك بمقياس البوية، وطي المشمع نظيفاً.',
    },
  ],
  en: [
    {
      step: '01',
      duration: '20 Mins',
      title: 'On-Site Setup & Containment',
      desc: 'Position mobile trailer 5–10m away with stabilizing jacks and lay down heavy containment tarps beneath the vehicle.',
    },
    {
      step: '02',
      duration: '45 Mins',
      title: 'Precision Glass & Sensor Masking',
      desc: 'Seal windshields, trim, lights, wiring harnesses, and wheel hubs using waterproof tape and heavy shields.',
    },
    {
      step: '03',
      duration: '2.5 Hrs',
      title: 'Controlled Wet Dustless Blasting',
      desc: 'Operate at 6.5 bar with tungsten carbide nozzle at 45° to strip paint, putty, and rust to clean 85 µm steel.',
    },
    {
      step: '04',
      duration: '30 Mins',
      title: 'Rust-Inhibitor Rinse & Handover',
      desc: 'Rinse with 72h rust inhibitor, air-dry, verify thickness gauge reading, and pack waste tarps cleanly.',
    },
  ],
};

export function PublicPlatform({ onOpenAdmin }: PublicPlatformProps) {
  const { language, siteConfig, services, gallery, beforeAfterPairs, createBooking } = usePlatform();
  const t = UI_COPY[language];

  const activeServices = useMemo(
    () => services.filter((s) => s.isActive).sort((a, b) => a.sortOrder - b.sortOrder),
    [services]
  );

  const activeGallery = useMemo(
    () => gallery.filter((g) => g.isActive).sort((a, b) => a.sortOrder - b.sortOrder),
    [gallery]
  );

  const activePairs = useMemo(
    () => beforeAfterPairs.filter((p) => p.isActive).sort((a, b) => a.sortOrder - b.sortOrder),
    [beforeAfterPairs]
  );

  const [selectedPairIndex, setSelectedPairIndex] = useState(0);
  const activePair = activePairs[selectedPairIndex] || activePairs[0];

  const [galleryFilter, setGalleryFilter] = useState<'all' | GalleryCategory>('all');
  const [selectedLightbox, setSelectedLightbox] = useState<GalleryItem | null>(null);

  // Booking Form State
  const [customerName, setCustomerName] = useState('');
  const [phone, setPhone] = useState('');
  const [clientType, setClientType] = useState<'B2B' | 'B2C'>('B2B');
  const [vehicleModel, setVehicleModel] = useState('');
  const [area, setArea] = useState(language === 'en' ? 'El-Herafeyeen / Cairo' : 'الحرفيين / القاهرة');
  const [selectedServiceId, setSelectedServiceId] = useState<string>(
    activeServices[0]?.id || 'b2b-workshops'
  );
  const [preferredWindow, setPreferredWindow] = useState('الأسبوع القادم (الفترة الصباحية)');
  const [notes, setNotes] = useState('');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethodId>(
    siteConfig.enabledGateways[0] || 'instapay'
  );

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [receipt, setReceipt] = useState<CheckoutReceipt | null>(null);
  const [copiedRef, setCopiedRef] = useState(false);

  const selectedService: ServicePackage | undefined =
    activeServices.find((s) => s.id === selectedServiceId) || activeServices[0];

  const filteredGallery = useMemo(() => {
    if (galleryFilter === 'all') return activeGallery;
    return activeGallery.filter((item) => item.category === galleryFilter);
  }, [activeGallery, galleryFilter]);

  const scrollToBooking = (service?: ServicePackage) => {
    if (service) {
      setSelectedServiceId(service.id);
      if (service.segment === 'B2B' || service.segment === 'DEMO') setClientType('B2B');
      if (service.segment === 'B2C') setClientType('B2C');
    }
    const el = document.getElementById('booking');
    el?.scrollIntoView({ behavior: 'smooth' });
  };

  const buildWhatsappHref = (customMessage?: string) => {
    const cleanNumber = siteConfig.whatsapp.replace(/[^0-9]/g, '') || '201025039382';
    const defaultMsg =
      language === 'en'
        ? `Hello ${siteConfig.brandNameEn || 'Fabrika Blast'}, I would like to inquire about wet dustless blasting for my vehicle.`
        : `مرحباً ${siteConfig.brandName}، أرغب في الاستفسار عن خدمة السفع الرطب وإعادة السيارة للصاج الأصلي.`;
    return `https://wa.me/${cleanNumber}?text=${encodeURIComponent(customMessage || defaultMsg)}`;
  };

  const handleBookingSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const trimmedName = customerName.trim();
    const trimmedPhone = phone.replace(/\s+/g, '');
    const trimmedVehicle = vehicleModel.trim();
    const trimmedArea = area.trim();

    if (trimmedName.length < 2) {
      setFormError(
        language === 'en'
          ? 'Please enter your name or body shop name.'
          : 'يرجى إدخال الاسم أو اسم مركز السمكرة بشكل صحيح.'
      );
      return;
    }
    if (!/^[0-9+]{8,16}$/.test(trimmedPhone)) {
      setFormError(
        language === 'en'
          ? 'Please enter a valid 11-digit Egyptian mobile number.'
          : 'يرجى إدخال رقم هاتف مصري صحيح مكون من 11 رقماً.'
      );
      return;
    }
    if (trimmedVehicle.length < 2) {
      setFormError(
        language === 'en'
          ? 'Please specify the vehicle make and model.'
          : 'يرجى تحديد نوع وموديل السيارة (أو عدد السيارات للمركز).'
      );
      return;
    }
    if (!selectedService) {
      setFormError(language === 'en' ? 'Please select a service package.' : 'يرجى اختيار الباقة المطلوبة.');
      return;
    }

    setSubmitting(true);
    try {
      const refCode = `FB-${new Date().getFullYear().toString().slice(-2)}${String(
        Math.floor(1000 + Math.random() * 8999)
      )}`;
      const depositEgp =
        selectedService.segment === 'DEMO'
          ? 0
          : selectedService.depositAmount || siteConfig.depositAmountEgp;
      const quotedEgp = selectedService.priceMin || 0;
      const serviceTitleDisplay = pickText(language, selectedService.title, selectedService.titleEn);

      const checkoutResp = await fetch(getApiUrl('/api/payments/create-checkout'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          referenceCode: refCode,
          serviceTitle: serviceTitleDisplay,
          paymentMethod,
          depositAmountEgp: depositEgp,
          customerName: trimmedName,
          phone: trimmedPhone,
          instapayHandle: siteConfig.instapayHandle,
          vodafoneCashNumber: siteConfig.vodafoneCashNumber,
          fawryMerchantCode: siteConfig.fawryMerchantCode,
          paymobIframeUrl: siteConfig.paymobIframeUrl,
        }),
      });

      const checkoutData = (await checkoutResp.json()) as {
        paymentReference?: string;
        instructions?: string;
        redirectUrl?: string;
        error?: string;
      };

      if (!checkoutResp.ok) {
        throw new Error(checkoutData.error || 'Checkout session failed.');
      }

      const bookingId = await createBooking({
        referenceCode: refCode,
        customerName: trimmedName,
        phone: trimmedPhone,
        clientType,
        vehicleModel: trimmedVehicle,
        area: trimmedArea,
        serviceId: selectedService.id,
        serviceTitle: serviceTitleDisplay,
        preferredWindow,
        notes: notes.trim(),
        status: 'waitlist',
        paymentMethod,
        paymentStatus: paymentMethod === 'cash_on_site' ? 'unpaid' : 'pending_verification',
        paymentReference: checkoutData.paymentReference || refCode,
        depositAmountEgp: depositEgp,
        quotedPriceEgp: quotedEgp,
        loyaltyStampCount: clientType === 'B2B' ? 1 : 0,
      });

      setReceipt({
        referenceCode: refCode,
        bookingId,
        serviceTitle: serviceTitleDisplay,
        vehicleModel: trimmedVehicle,
        area: trimmedArea,
        paymentMethod,
        paymentReference: checkoutData.paymentReference || refCode,
        depositAmountEgp: depositEgp,
        instructions: checkoutData.instructions || '',
        redirectUrl: checkoutData.redirectUrl,
      });
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Error creating booking.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyRef = async (val: string) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedRef(true);
      setTimeout(() => setCopiedRef(false), 2000);
    } catch {
      // Ignore clipboard failure
    }
  };

  const heroTitle = pickText(language, siteConfig.heroTitle, siteConfig.heroTitleEn);
  const heroSubtitle = pickText(language, siteConfig.heroSubtitle, siteConfig.heroSubtitleEn);
  const scarcityTitle = pickText(language, siteConfig.scarcityTitle, siteConfig.scarcityTitleEn);
  const scarcitySubtitle = pickText(language, siteConfig.scarcitySubtitle, siteConfig.scarcitySubtitleEn);
  const brandName = pickText(language, siteConfig.brandName, siteConfig.brandNameEn);
  const brandTagline = pickText(language, siteConfig.brandTagline, siteConfig.brandTaglineEn);
  const waitlistHeading = pickText(language, siteConfig.waitlistMonthLabel, siteConfig.waitlistMonthLabelEn);
  const coverageText = pickText(language, siteConfig.serviceAreas, siteConfig.serviceAreasEn);

  const specializedShowcase = [
    {
      title: language === 'en' ? 'Alloy Wheels & Brake Calipers' : 'تنظيف وتجديد الجنوط والكليبرات',
      desc:
        language === 'en'
          ? '100% safe for aluminum alloys — strips baked clearcoat & brake dust ready for powder coat.'
          : 'أمان تام 100% على سبائك الألومنيوم، إزالة الطلاء والصدأ في دقائق للتجهيز المباشر للباودر كوت.',
      imageUrl: '/assets/aistudio/image_2e4de1f_5adc82e8.jpg',
    },
    {
      title: language === 'en' ? 'Engine Bay & Aluminum Block' : 'تنظيف حوض الموتور وبلوك المحرك',
      desc:
        language === 'en'
          ? 'Eliminates heavy grease and carbon with full wiring & sensor shielding — zero high-pressure water damage.'
          : 'إزالة أصعب الشحوم والكربون مع عزل كامل للضفيرة والحساسات لإعادة الألومنيوم لحالة الزيرو.',
      imageUrl: '/assets/aistudio/image_8b17f024_d44120c6.jpg',
    },
    {
      title: language === 'en' ? 'Motorcycles & 4x4 Chassis Frames' : 'شاسيهات الموتوسيكلات وسيارات 4x4',
      desc:
        language === 'en'
          ? 'Reaches deep frame welds and suspension crevices with 72-hour flash-rust inhibitor protection.'
          : 'إزالة البارومة والصدأ من الزوايا الضيقة ولحامات الشاسيه مع حماية فورية مانعة للصدأ 72 ساعة.',
      imageUrl: '/assets/aistudio/image_1c4c2a2e_55f05e7c.jpg',
    },
  ];

  return (
    <div id="top" className="min-h-screen bg-[#0E1014] text-[#F3F4F6]">
      <Navbar onSelectBooking={() => scrollToBooking()} />

      <main>
        {/* Scarcity Live Status Strip */}
        {siteConfig.isCurrentMonthFull && (
          <div className="bg-[#171A21] border-b border-[#F5B800]/25">
            <div className="max-w-[1280px] mx-auto px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs sm:text-sm">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="font-bold text-[#F5B800]">{scarcityTitle}</span>
                <span className="text-neutral-500" aria-hidden="true">
                  ·
                </span>
                <span className="text-neutral-300">{scarcitySubtitle}</span>
              </div>
              <button
                type="button"
                onClick={() => scrollToBooking()}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F5B800] hover:underline whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
              >
                <span>{t.waitlistAction}</span>
                {language === 'en' ? <ArrowRight className="w-3.5 h-3.5" /> : <ArrowLeft className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>
        )}

        {/* Hero Section */}
        <section className="pt-10 pb-14 md:pt-16 md:pb-20 border-b border-white/10">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
              <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
                <div className="text-xs sm:text-sm font-semibold text-[#F5B800] flex flex-wrap items-center gap-2">
                  <Globe2 className="w-4 h-4 shrink-0" />
                  <span>{t.heroBadge1}</span>
                  <span aria-hidden="true">·</span>
                  <span>{t.heroBadge2}</span>
                  <span aria-hidden="true">·</span>
                  <span>{t.heroBadge3}</span>
                </div>

                <h1
                  className="font-display font-bold text-white leading-[1.2] tracking-tight"
                  style={{ fontSize: 'clamp(1.95rem, 3.6vw, 3.2rem)', textWrap: 'balance' }}
                >
                  {heroTitle}
                </h1>

                <p className="text-base sm:text-lg text-neutral-300 leading-relaxed max-w-2xl">
                  {heroSubtitle}
                </p>

                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <button
                    type="button"
                    onClick={() => scrollToBooking()}
                    className="px-7 py-3.5 bg-[#F5B800] text-[#0E1014] font-bold text-sm sm:text-base rounded-lg hover:bg-[#ffd033] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    {t.heroCtaPrimary}
                  </button>

                  <a
                    href="#simulator"
                    className="inline-flex items-center gap-2 px-5 py-3.5 border border-[#F5B800]/50 bg-[#F5B800]/10 text-[#F5B800] font-bold text-sm sm:text-base rounded-lg hover:bg-[#F5B800]/20 transition-colors whitespace-nowrap shrink-0"
                  >
                    <span>{t.navSimulator}</span>
                  </a>

                  <a
                    href={buildWhatsappHref()}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-2 px-6 py-3.5 border border-white/15 bg-[#171A21] text-white font-semibold text-sm sm:text-base rounded-lg hover:border-[#F5B800]/60 transition-colors whitespace-nowrap shrink-0"
                  >
                    <MessageCircle className="w-4 h-4 text-[#F5B800]" />
                    <span>
                      {t.heroWhatsappDirect}{' '}
                      <span className="font-mono-num" dir="ltr">
                        {siteConfig.phone}
                      </span>
                    </span>
                  </a>
                </div>
              </div>

              <div className="lg:col-span-6">
                <div className="relative h-full min-h-[280px] sm:min-h-[360px] rounded-xl overflow-hidden border border-white/10 bg-[#171A21]">
                  <MediaImage
                    src={siteConfig.heroImageUrl}
                    alt={brandName}
                    className="w-full h-full object-cover"
                  />
                  <div className="absolute inset-0 bg-gradient-to-t from-[#0E1014]/85 via-transparent to-transparent pointer-events-none" />
                  <div className="absolute bottom-4 right-4 left-4 flex flex-wrap items-center justify-between gap-2 text-xs text-neutral-200">
                    <span className="font-semibold">{brandTagline}</span>
                    <span className="font-mono-num text-[#F5B800] font-semibold">150 CFM · 6.5 BAR</span>
                  </div>
                </div>
              </div>
            </div>

            {/* First-in-Egypt & Proven in USA / UAE / Top Automakers Credibility Band */}
            <div className="mt-10 rounded-xl bg-[#14171D] border border-[#F5B800]/30 p-5 sm:p-6 space-y-5">
              <div className="flex flex-col md:flex-row md:items-center justify-between gap-2 border-b border-white/10 pb-4">
                <div className="flex items-center gap-2 text-sm sm:text-base font-bold text-[#F5B800]">
                  <Globe2 className="w-5 h-5 shrink-0" />
                  <span>{t.globalProofTitle}</span>
                </div>
                <p className="text-xs sm:text-sm text-neutral-300 max-w-2xl">{t.globalProofSubtitle}</p>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                {t.globalProofCards.map((card, i) => (
                  <div key={i} className="rounded-lg bg-[#0E1014] border border-white/10 p-4 space-y-1.5">
                    <div className="text-[11px] font-mono-num font-bold text-[#F5B800]">{card.region}</div>
                    <div className="text-sm font-bold text-white">{card.title}</div>
                    <p className="text-xs text-neutral-400 leading-relaxed">{card.desc}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* 4-Column Quantitative Proof Strip */}
            <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 gap-4 sm:gap-6 pt-8 border-t border-white/10">
              {t.metrics.map((m, idx) => (
                <div key={idx} className="bg-[#171A21] border border-white/10 rounded-xl p-5 space-y-1.5">
                  <div className={`font-mono-num text-2xl sm:text-3xl font-bold ${idx === 0 ? 'text-[#F5B800]' : 'text-white'}`}>
                    {m.value}
                  </div>
                  <div className="text-sm font-semibold text-white">{m.title}</div>
                  <p className="text-xs text-neutral-400">{m.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Section 01: Interactive Before & After Comparison + 3 Specialized Services */}
        <section id="before-after" className="py-16 md:py-24 border-b border-white/10 bg-[#12151B]">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-14">
            <div className="space-y-6">
              <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
                <div className="space-y-2 max-w-2xl">
                  <div className="text-xs font-semibold text-[#F5B800]">{t.beforeAfterKicker}</div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-white" style={{ textWrap: 'balance' }}>
                    {t.beforeAfterTitle}
                  </h2>
                  <p className="text-sm text-neutral-400 leading-relaxed">{t.beforeAfterSubtitle}</p>
                </div>

                {activePairs.length > 1 && (
                  <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#171A21] border border-white/10 rounded-lg self-start">
                    {activePairs.map((pair, idx) => (
                      <button
                        key={pair.id}
                        type="button"
                        onClick={() => setSelectedPairIndex(idx)}
                        className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                          selectedPairIndex === idx
                            ? 'bg-[#F5B800] text-[#0E1014]'
                            : 'text-neutral-300 hover:text-white'
                        }`}
                      >
                        {language === 'en' ? `Vehicle #${idx + 1}` : `نموذج ${idx + 1}`}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              {activePair && (
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
                  <div className="lg:col-span-8">
                    <BeforeAfterSlider pair={activePair} language={language} />
                  </div>
                  <div className="lg:col-span-4 p-6 rounded-xl bg-[#171A21] border border-white/10 space-y-4">
                    <div className="text-xs font-mono-num text-[#F5B800]">
                      {language === 'en' ? activePair.durationBadgeEn : activePair.durationBadgeAr} · {activePair.gaugeSpec}
                    </div>
                    <h3 className="text-lg font-bold text-white leading-snug">
                      {language === 'en' ? activePair.titleEn : activePair.titleAr}
                    </h3>
                    <p className="text-sm text-neutral-300 leading-relaxed">
                      {language === 'en' ? activePair.subtitleEn : activePair.subtitleAr}
                    </p>
                    <div className="pt-2 border-t border-white/10 space-y-2 text-xs text-neutral-300">
                      <div className="flex items-center justify-between">
                        <span className="text-neutral-400">{language === 'en' ? 'Before Stage' : 'مرحلة ما قبل السفع'}</span>
                        <span className="font-medium text-white">
                          {language === 'en' ? activePair.beforeLabelEn : activePair.beforeLabelAr}
                        </span>
                      </div>
                      <div className="flex items-center justify-between">
                        <span className="text-neutral-400">{language === 'en' ? 'Final Finish' : 'النتيجة النهائية'}</span>
                        <span className="font-semibold text-[#F5B800]">
                          {language === 'en' ? activePair.afterLabelEn : activePair.afterLabelAr}
                        </span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => scrollToBooking()}
                      className="w-full py-3 px-4 rounded-lg bg-[#F5B800] text-[#0E1014] text-xs sm:text-sm font-bold hover:bg-[#ffd033] cursor-pointer"
                    >
                      {t.bookSimilar}
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* 3 Specialized Applications (Wheels/Calipers, Engine Bay, Moto/4x4 Chassis) */}
            <div className="pt-10 border-t border-white/10 space-y-6">
              <div className="space-y-1.5">
                <div className="text-xs font-semibold text-[#F5B800]">{t.specializedKicker}</div>
                <h3 className="font-display text-xl sm:text-2xl font-bold text-white">{t.specializedTitle}</h3>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {specializedShowcase.map((card, idx) => (
                  <div
                    key={idx}
                    className="rounded-xl overflow-hidden border border-white/10 bg-[#171A21] flex flex-col"
                  >
                    <div className="aspect-[4/5] w-full bg-[#0E1014] overflow-hidden border-b border-white/10">
                      <MediaImage src={card.imageUrl} alt={card.title} className="w-full h-full object-cover" />
                    </div>
                    <div className="p-5 space-y-2 flex-1 flex flex-col justify-between">
                      <div>
                        <h4 className="text-base font-bold text-white">{card.title}</h4>
                        <p className="text-xs sm:text-sm text-neutral-400 mt-1.5 leading-relaxed">{card.desc}</p>
                      </div>
                      <button
                        type="button"
                        onClick={() => scrollToBooking()}
                        className="mt-4 w-full py-2.5 rounded-lg bg-white/10 hover:bg-[#F5B800] hover:text-[#0E1014] text-xs font-bold text-white transition-colors cursor-pointer"
                      >
                        {t.ctaBook}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Customer Video & Photo AI "After Execution" Simulator */}
        <CustomerMediaSimulator
          language={language}
          onBookWithSimulation={(summaryNote: string, subjectType: SimulationSubjectType) => {
            setNotes((prev) => (prev ? `${prev}\n${summaryNote}` : summaryNote));
            if (subjectType === 'single_part') {
              const partPkg = activeServices.find((s) => s.segment === 'CHASSIS');
              if (partPkg) setSelectedServiceId(partPkg.id);
            }
            scrollToBooking();
          }}
        />

        {/* Section 02: Services & Pricing */}
        <section id="services" className="py-16 md:py-24 border-b border-white/10">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-10">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div className="space-y-2 max-w-2xl">
                <div className="text-xs font-semibold text-[#F5B800]">{t.servicesKicker}</div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white" style={{ textWrap: 'balance' }}>
                  {t.servicesTitle}
                </h2>
              </div>
              <p className="text-sm text-neutral-400 max-w-md">{t.servicesNote}</p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
              {activeServices.map((service) => {
                const title = pickText(language, service.title, service.titleEn);
                const subtitle = pickText(language, service.subtitle, service.subtitleEn);
                const duration = pickText(language, service.durationLabel, service.durationLabelEn);
                const feats =
                  language === 'en' && service.featuresEn?.length ? service.featuresEn : service.features;
                return (
                  <article
                    key={service.id}
                    className={`rounded-xl border transition-colors overflow-hidden flex flex-col ${
                      service.isFeatured
                        ? 'bg-[#171A21] border-[#F5B800]/45'
                        : 'bg-[#14171D] border-white/10'
                    }`}
                  >
                    <div className="aspect-[16/9] w-full bg-[#0E1014] overflow-hidden border-b border-white/10">
                      <MediaImage src={service.imageUrl} alt={title} className="w-full h-full object-cover" />
                    </div>

                    <div className="p-6 flex-1 flex flex-col justify-between space-y-6">
                      <div className="space-y-4">
                        <div className="flex flex-wrap items-center gap-2 text-xs text-neutral-400">
                          <span className="font-semibold text-[#F5B800]">{service.segment}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono-num">{duration}</span>
                          {service.isFeatured && (
                            <>
                              <span aria-hidden="true">·</span>
                              <span className="text-white font-medium">{t.mostRequested}</span>
                            </>
                          )}
                        </div>

                        <div>
                          <h3 className="text-xl font-bold text-white">{title}</h3>
                          <p className="text-sm text-neutral-400 mt-1">{subtitle}</p>
                        </div>

                        <div className="pt-2 pb-3 border-y border-white/10 flex items-baseline justify-between gap-4">
                          <div>
                            {service.priceMin === 0 && service.priceMax === 0 ? (
                              <span className="font-mono-num text-xl font-bold text-[#F5B800]">
                                {t.freeForShops}
                              </span>
                            ) : (
                              <div className="font-mono-num text-2xl font-bold text-white">
                                {service.priceMin.toLocaleString('en-US')} – {service.priceMax.toLocaleString('en-US')}{' '}
                                <span className="text-sm font-normal text-neutral-400">{t.egp}</span>
                              </div>
                            )}
                          </div>
                          {service.depositAmount > 0 && (
                            <div className="text-xs text-neutral-400 font-mono-num">
                              {t.depositLabel} {service.depositAmount.toLocaleString('en-US')} {t.egp}
                            </div>
                          )}
                        </div>

                        <ul className="space-y-2 text-sm text-neutral-300">
                          {feats.map((feat, idx) => (
                            <li key={idx} className="flex items-start gap-2.5">
                              <Check className="w-4 h-4 text-[#F5B800] shrink-0 mt-1" />
                              <span>{feat}</span>
                            </li>
                          ))}
                        </ul>
                      </div>

                      <button
                        type="button"
                        onClick={() => scrollToBooking(service)}
                        className={`w-full py-3 px-5 rounded-lg text-sm font-bold transition-colors cursor-pointer ${
                          service.isFeatured
                            ? 'bg-[#F5B800] text-[#0E1014] hover:bg-[#ffd033]'
                            : 'bg-white/10 text-white hover:bg-white/15'
                        }`}
                      >
                        {service.segment === 'DEMO' ? t.btnDemo : t.btnSelectPackage}
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* Section 03: Technical Comparison & 4-Stage Workflow */}
        <section id="comparison" className="py-16 md:py-24 border-b border-white/10 bg-[#12151B]">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-16">
            <div className="space-y-8">
              <div className="space-y-2 max-w-2xl">
                <div className="text-xs font-semibold text-[#F5B800]">{t.comparisonKicker}</div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white" style={{ textWrap: 'balance' }}>
                  {t.comparisonTitle}
                </h2>
              </div>

              <div className="overflow-x-auto rounded-xl border border-white/10 bg-[#171A21]">
                <table className={`w-full ${language === 'en' ? 'text-left' : 'text-right'} border-collapse`}>
                  <thead>
                    <tr className="border-b border-white/10 text-xs sm:text-sm text-neutral-400">
                      <th className="py-4 px-5 font-semibold">{t.comparisonTh1}</th>
                      <th className="py-4 px-5 font-bold text-[#F5B800]">{t.comparisonTh2}</th>
                      <th className="py-4 px-5 font-semibold text-neutral-400">{t.comparisonTh3}</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10 text-sm">
                    {COMPARISON_ROWS[language].map((row) => (
                      <tr key={row.criterion} className="hover:bg-white/[0.02]">
                        <td className="py-4 px-5 font-semibold text-white">{row.criterion}</td>
                        <td className="py-4 px-5 text-emerald-300 font-medium">{row.fabrika}</td>
                        <td className="py-4 px-5 text-neutral-400">{row.traditional}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-stretch">
              <div className="lg:col-span-7 space-y-6">
                <div>
                  <div className="text-xs font-semibold text-[#F5B800] mb-1">{t.workflowKicker}</div>
                  <h3 className="text-2xl font-bold text-white">{t.workflowTitle}</h3>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  {WORKFLOW_STAGES[language].map((stage) => (
                    <div
                      key={stage.step}
                      className="p-5 rounded-xl bg-[#171A21] border border-white/10 space-y-2"
                    >
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-mono-num font-bold text-[#F5B800]">{stage.step}</span>
                        <span className="font-mono-num text-neutral-400">{stage.duration}</span>
                      </div>
                      <h4 className="font-bold text-white text-base">{stage.title}</h4>
                      <p className="text-xs sm:text-sm text-neutral-400 leading-relaxed">{stage.desc}</p>
                    </div>
                  ))}
                </div>
              </div>

              <div className="lg:col-span-5 grid grid-cols-1 gap-4">
                <div className="rounded-xl overflow-hidden border border-white/10 bg-[#171A21] flex flex-col">
                  <div className="aspect-[16/9] overflow-hidden">
                    <MediaImage
                      src="/assets/aistudio/image_76088160_50427a43.jpg"
                      alt="85 um Digital Gauge"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-4 text-xs sm:text-sm text-neutral-300">
                    {language === 'en'
                      ? 'Digital metal thickness reading (85 µm) proves zero thinning or wear after stripping.'
                      : 'فحص سُمك الصاج الرقمي (85 µm) يثبت عدم تأثر المعدن الأصلي بعد إزالة الطلاء.'}
                  </div>
                </div>

                <div className="rounded-xl overflow-hidden border border-white/10 bg-[#171A21] flex flex-col">
                  <div className="aspect-[16/9] overflow-hidden">
                    <MediaImage
                      src="/assets/aistudio/image_ed49ba41_3107c0bd.jpg"
                      alt="Aluminum Soda Blasting Safety Proof"
                      className="w-full h-full object-cover"
                    />
                  </div>
                  <div className="p-4 text-xs sm:text-sm text-neutral-300">
                    {language === 'en'
                      ? 'Safety Proof: Strips paint off a thin aluminum beverage can with zero denting.'
                      : 'تجربة الأمان: إزالة الطلاء من علبة ألومنيوم رقيقة بدون أدنى انبعاج أو ثقب.'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Section 04: Filterable Portfolio Gallery */}
        <section id="gallery" className="py-16 md:py-24 border-b border-white/10">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6 space-y-10">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-6">
              <div className="space-y-2">
                <div className="text-xs font-semibold text-[#F5B800]">{t.galleryKicker}</div>
                <h2 className="font-display text-2xl sm:text-3xl font-bold text-white">{t.galleryTitle}</h2>
              </div>

              <div className="flex flex-wrap items-center gap-1.5 p-1 bg-[#171A21] border border-white/10 rounded-lg self-start">
                {(
                  [
                    { id: 'all', label: t.galleryFilters.all },
                    { id: 'specialized', label: t.galleryFilters.specialized },
                    { id: 'classic', label: t.galleryFilters.classic },
                    { id: 'modern', label: t.galleryFilters.modern },
                    { id: 'chassis', label: t.galleryFilters.chassis },
                    { id: 'equipment', label: t.galleryFilters.equipment },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setGalleryFilter(tab.id)}
                    className={`px-3.5 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      galleryFilter === tab.id
                        ? 'bg-[#F5B800] text-[#0E1014]'
                        : 'text-neutral-300 hover:text-white'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
              {filteredGallery.map((item) => {
                const title = pickText(language, item.title, item.titleEn);
                const model = pickText(language, item.carModel, item.carModelEn);
                const dur = pickText(language, item.durationHours, item.durationHoursEn);
                const gauge = pickText(language, item.metalGaugeUm, item.metalGaugeUmEn);
                const summary = pickText(language, item.summary, item.summaryEn);
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => setSelectedLightbox(item)}
                    className={`${language === 'en' ? 'text-left' : 'text-right'} group rounded-xl border border-white/10 bg-[#171A21] overflow-hidden hover:border-[#F5B800]/50 transition-colors cursor-pointer flex flex-col`}
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden bg-[#0E1014]">
                      <MediaImage
                        src={item.imageUrl}
                        alt={title}
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-200"
                      />
                    </div>
                    <div className="p-5 space-y-2 flex-1 flex flex-col justify-between w-full">
                      <div className="space-y-1.5">
                        <div className="text-xs text-neutral-400 flex flex-wrap items-center gap-2 font-mono-num">
                          <span className="text-[#F5B800]">{model}</span>
                          <span aria-hidden="true">·</span>
                          <span>{dur}</span>
                          <span aria-hidden="true">·</span>
                          <span>{gauge}</span>
                        </div>
                        <h3 className="text-base font-bold text-white group-hover:text-[#F5B800] transition-colors">
                          {title}
                        </h3>
                        <p className="text-xs text-neutral-400 line-clamp-2 leading-relaxed">{summary}</p>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        </section>

        {/* Section 05: Booking Engine + Online Deposit Payment + WhatsApp Handoff */}
        <section id="booking" className="py-16 md:py-24 bg-[#12151B]">
          <div className="max-w-[1280px] mx-auto px-4 sm:px-6">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 items-start">
              <div className="lg:col-span-5 space-y-6">
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[#F5B800]">{t.bookingKicker}</div>
                  <h2 className="font-display text-2xl sm:text-3xl font-bold text-white" style={{ textWrap: 'balance' }}>
                    {waitlistHeading}
                  </h2>
                  <p className="text-sm text-neutral-300 leading-relaxed">{t.bookingSubtitle}</p>
                </div>

                <div className="rounded-xl border border-white/10 bg-[#171A21] p-5 space-y-4">
                  <div className="flex items-start gap-3">
                    <CalendarClock className="w-5 h-5 text-[#F5B800] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-sm font-bold text-white">{t.vipTitle}</div>
                      <p className="text-xs text-neutral-400 mt-0.5">{t.vipDesc}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <Shield className="w-5 h-5 text-[#F5B800] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-sm font-bold text-white">{t.loyaltyTitle}</div>
                      <p className="text-xs text-neutral-400 mt-0.5">{t.loyaltyDesc}</p>
                    </div>
                  </div>
                  <div className="flex items-start gap-3">
                    <MapPin className="w-5 h-5 text-[#F5B800] shrink-0 mt-0.5" />
                    <div>
                      <div className="text-sm font-bold text-white">{t.coverageTitle}</div>
                      <p className="text-xs text-neutral-400 mt-0.5">{coverageText}</p>
                    </div>
                  </div>
                </div>

                <div className="rounded-xl overflow-hidden border border-white/10 bg-[#171A21]">
                  <div className="aspect-[16/9] overflow-hidden">
                    <MediaImage
                      src="/assets/aistudio/image_920a5b96_599bad4f.jpg"
                      alt="Safe Media Wet Blasting"
                      className="w-full h-full object-cover"
                    />
                  </div>
                </div>
              </div>

              <div className="lg:col-span-7">
                {receipt ? (
                  <div className="rounded-xl border border-[#F5B800]/50 bg-[#171A21] p-6 sm:p-8 space-y-6">
                    <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-5">
                      <div>
                        <div className="text-xs font-bold text-emerald-400">
                          {language === 'en' ? 'Booking Confirmed' : 'تم تسجيل الطلب بنجاح'}
                        </div>
                        <h3 className="text-2xl font-bold text-white mt-1">
                          {language === 'en' ? 'Booking & Deposit Receipt' : 'إيصال الحجز المبدئي والدفع'}
                        </h3>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleCopyRef(receipt.referenceCode)}
                        className="inline-flex items-center gap-2 px-3 py-2 rounded-lg bg-white/5 border border-white/10 text-xs font-mono-num text-[#F5B800] hover:bg-white/10 cursor-pointer"
                      >
                        <span>{receipt.referenceCode}</span>
                        {copiedRef ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
                      <div className="p-3.5 rounded-lg bg-[#0E1014] border border-white/10">
                        <div className="text-xs text-neutral-400">{language === 'en' ? 'Package' : 'الباقة المختارة'}</div>
                        <div className="font-semibold text-white mt-0.5">{receipt.serviceTitle}</div>
                      </div>
                      <div className="p-3.5 rounded-lg bg-[#0E1014] border border-white/10">
                        <div className="text-xs text-neutral-400">{language === 'en' ? 'Vehicle & Area' : 'السيارة والمنطقة'}</div>
                        <div className="font-semibold text-white mt-0.5">
                          {receipt.vehicleModel} · {receipt.area}
                        </div>
                      </div>
                      <div className="p-3.5 rounded-lg bg-[#0E1014] border border-white/10">
                        <div className="text-xs text-neutral-400">{language === 'en' ? 'Payment Reference' : 'مرجع الدفع الإلكتروني'}</div>
                        <div className="font-mono-num font-semibold text-[#F5B800] mt-0.5">
                          {receipt.paymentReference}
                        </div>
                      </div>
                      <div className="p-3.5 rounded-lg bg-[#0E1014] border border-white/10">
                        <div className="text-xs text-neutral-400">{language === 'en' ? 'Deposit Amount' : 'عربون تأكيد الدور'}</div>
                        <div className="font-mono-num font-semibold text-white mt-0.5">
                          {receipt.depositAmountEgp === 0
                            ? language === 'en'
                              ? '0 EGP (Free)'
                              : '0 ج.م (مجاني)'
                            : `${receipt.depositAmountEgp.toLocaleString('en-US')} ${t.egp}`}
                        </div>
                      </div>
                    </div>

                    <div className="p-4 rounded-lg bg-[#0E1014] border border-[#F5B800]/30 space-y-2">
                      <div className="text-xs font-bold text-[#F5B800]">
                        {language === 'en'
                          ? PAYMENT_LABELS[receipt.paymentMethod].enTitle
                          : PAYMENT_LABELS[receipt.paymentMethod].arTitle}
                      </div>
                      <p className="text-sm text-neutral-200 leading-relaxed">{receipt.instructions}</p>
                      {receipt.redirectUrl && (
                        <a
                          href={receipt.redirectUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-2 mt-2 px-4 py-2 rounded-lg bg-[#F5B800] text-[#0E1014] text-xs font-bold"
                        >
                          <span>{language === 'en' ? 'Open Card Payment Gateway' : 'فتح بوابة الدفع بالبطاقة الآن'}</span>
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 pt-2">
                      <a
                        href={buildWhatsappHref(
                          `Fabrika Blast Booking #${receipt.referenceCode}\nName: ${customerName}\nVehicle: ${receipt.vehicleModel}\nService: ${receipt.serviceTitle}\nArea: ${receipt.area}\nPayment Ref: ${receipt.paymentReference}`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex-1 min-w-[220px] inline-flex items-center justify-center gap-2 py-3.5 px-6 rounded-lg bg-[#25D366] text-[#0E1014] font-bold text-sm hover:brightness-105 transition-all"
                      >
                        <MessageCircle className="w-4 h-4" />
                        <span>
                          {language === 'en'
                            ? 'Send Vehicle Photos & Confirm via WhatsApp'
                            : 'إرسال صور السيارة وتأكيد الدور على واتساب'}
                        </span>
                      </a>

                      <button
                        type="button"
                        onClick={() => setReceipt(null)}
                        className="py-3.5 px-5 rounded-lg border border-white/15 text-sm font-semibold text-neutral-300 hover:bg-white/5 cursor-pointer"
                      >
                        {language === 'en' ? 'Book Another Vehicle' : 'حجز سيارة أخرى'}
                      </button>
                    </div>
                  </div>
                ) : (
                  <form
                    onSubmit={handleBookingSubmit}
                    className="rounded-xl border border-white/10 bg-[#171A21] p-6 sm:p-8 space-y-5"
                  >
                    <div className="flex items-center justify-between border-b border-white/10 pb-4">
                      <div>
                        <h3 className="text-xl font-bold text-white">{t.formHeading}</h3>
                        <p className="text-xs text-neutral-400 mt-1">{t.formSubheading}</p>
                      </div>
                      <SlidersHorizontal className="w-5 h-5 text-[#F5B800]" />
                    </div>

                    {formError && (
                      <div className="p-3.5 rounded-lg bg-red-500/10 border border-red-500/30 text-sm text-red-300">
                        {formError}
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-neutral-300">{t.fieldCustomerName}</label>
                        <input
                          type="text"
                          required
                          maxLength={100}
                          value={customerName}
                          onChange={(e) => setCustomerName(e.target.value)}
                          placeholder={language === 'en' ? 'e.g. Auto Center / Ahmed' : 'مثال: مركز المهندس / أحمد محمود'}
                          className="w-full px-3.5 py-2.5 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#F5B800]"
                        />
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-neutral-300">{t.fieldPhone}</label>
                        <input
                          type="tel"
                          required
                          maxLength={20}
                          dir="ltr"
                          value={phone}
                          onChange={(e) => setPhone(e.target.value)}
                          placeholder="010XXXXXXXX"
                          className="w-full px-3.5 py-2.5 rounded-lg bg-[#0E1014] border border-white/15 text-sm font-mono-num text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#F5B800] text-left"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-neutral-300">{t.fieldClientType}</label>
                        <div className="grid grid-cols-2 gap-2 p-1 bg-[#0E1014] border border-white/15 rounded-lg">
                          <button
                            type="button"
                            onClick={() => setClientType('B2B')}
                            className={`py-2 text-xs font-bold rounded-md transition-colors cursor-pointer ${
                              clientType === 'B2B' ? 'bg-[#F5B800] text-[#0E1014]' : 'text-neutral-300'
                            }`}
                          >
                            {t.clientB2B}
                          </button>
                          <button
                            type="button"
                            onClick={() => setClientType('B2C')}
                            className={`py-2 text-xs font-bold rounded-md transition-colors cursor-pointer ${
                              clientType === 'B2C' ? 'bg-[#F5B800] text-[#0E1014]' : 'text-neutral-300'
                            }`}
                          >
                            {t.clientB2C}
                          </button>
                        </div>
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-neutral-300">{t.fieldVehicle}</label>
                        <input
                          type="text"
                          required
                          maxLength={120}
                          value={vehicleModel}
                          onChange={(e) => setVehicleModel(e.target.value)}
                          placeholder={language === 'en' ? 'e.g. Mercedes W123 1982' : 'مثال: مرسيدس W123 1982 أو BMW F30'}
                          className="w-full px-3.5 py-2.5 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#F5B800]"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-neutral-300">{t.fieldService}</label>
                        <select
                          value={selectedServiceId}
                          onChange={(e) => setSelectedServiceId(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white focus:outline-none focus:border-[#F5B800]"
                        >
                          {activeServices.map((s) => (
                            <option key={s.id} value={s.id}>
                              {pickText(language, s.title, s.titleEn)}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="space-y-1.5">
                        <label className="block text-xs font-semibold text-neutral-300">{t.fieldArea}</label>
                        <input
                          type="text"
                          required
                          maxLength={100}
                          value={area}
                          onChange={(e) => setArea(e.target.value)}
                          className="w-full px-3.5 py-2.5 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white focus:outline-none focus:border-[#F5B800]"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-neutral-300">{t.fieldWindow}</label>
                      <select
                        value={preferredWindow}
                        onChange={(e) => setPreferredWindow(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white focus:outline-none focus:border-[#F5B800]"
                      >
                        <option value="الأسبوع القادم (الفترة الصباحية)">
                          {language === 'en' ? 'Next Week (9 AM Morning Slot)' : 'الأسبوع القادم (الفترة الصباحية 9 ص)'}
                        </option>
                        <option value="قائمة انتظار الشهر القادم (أسبوع 1)">
                          {language === 'en' ? 'Next Month VIP Waitlist — Week 1' : 'قائمة انتظار الشهر القادم — الأسبوع الأول'}
                        </option>
                        <option value="قائمة انتظار الشهر القادم (أسبوع 2)">
                          {language === 'en' ? 'Next Month VIP Waitlist — Week 2' : 'قائمة انتظار الشهر القادم — الأسبوع الثاني'}
                        </option>
                        <option value="تنسيق موعد سريع لحالة عاجلة">
                          {language === 'en' ? 'Priority Urgent Dispatch' : 'تنسيق موعد سريع لحالة عاجلة'}
                        </option>
                      </select>
                    </div>

                    <div className="space-y-2.5 pt-2">
                      <div className="flex items-center justify-between">
                        <label className="flex items-center gap-2 text-xs font-semibold text-neutral-200">
                          <CreditCard className="w-4 h-4 text-[#F5B800]" />
                          <span>{t.fieldPayment}</span>
                        </label>
                        {selectedService && selectedService.depositAmount > 0 && (
                          <span className="text-xs font-mono-num text-[#F5B800] font-semibold">
                            {t.depositLabel} {selectedService.depositAmount.toLocaleString('en-US')} {t.egp}
                          </span>
                        )}
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        {siteConfig.enabledGateways.map((gw) => (
                          <button
                            key={gw}
                            type="button"
                            onClick={() => setPaymentMethod(gw)}
                            className={`p-3 rounded-lg border ${
                              language === 'en' ? 'text-left' : 'text-right'
                            } transition-colors cursor-pointer ${
                              paymentMethod === gw
                                ? 'bg-[#F5B800]/10 border-[#F5B800] text-white'
                                : 'bg-[#0E1014] border-white/10 text-neutral-300 hover:border-white/25'
                            }`}
                          >
                            <div className="text-xs font-bold">
                              {language === 'en' ? PAYMENT_LABELS[gw].enTitle : PAYMENT_LABELS[gw].arTitle}
                            </div>
                            <div className="text-[11px] text-neutral-400 mt-0.5">
                              {language === 'en' ? PAYMENT_LABELS[gw].enSub : PAYMENT_LABELS[gw].arSub}
                            </div>
                          </button>
                        ))}
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <label className="block text-xs font-semibold text-neutral-300">{t.fieldNotes}</label>
                      <textarea
                        rows={2}
                        maxLength={500}
                        value={notes}
                        onChange={(e) => setNotes(e.target.value)}
                        className="w-full px-3.5 py-2.5 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#F5B800]"
                      />
                    </div>

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-3.5 px-6 rounded-lg bg-[#F5B800] text-[#0E1014] font-bold text-sm sm:text-base hover:bg-[#ffd033] disabled:opacity-60 transition-colors cursor-pointer"
                    >
                      {submitting ? t.submittingBooking : t.submitBooking}
                    </button>
                  </form>
                )}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer with discreet Lock Icon Only for Admin */}
      <footer className="border-t border-white/10 bg-[#0E1014] py-12">
        <div className="max-w-[1280px] mx-auto px-4 sm:px-6 flex flex-col md:flex-row items-start md:items-center justify-between gap-8">
          <div className="space-y-2">
            <div className="text-lg font-bold text-[#F5B800]">{brandName}</div>
            <p className="text-xs text-neutral-400 max-w-md">{brandTagline}</p>
            <div className="flex flex-wrap items-center gap-4 text-xs text-neutral-300 pt-1">
              <a href={`tel:${siteConfig.phone}`} className="inline-flex items-center gap-1.5 hover:text-[#F5B800]">
                <Phone className="w-3.5 h-3.5" />
                <span className="font-mono-num" dir="ltr">
                  {siteConfig.phone}
                </span>
              </a>
              <span aria-hidden="true">·</span>
              <a
                href={buildWhatsappHref()}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 hover:text-[#F5B800]"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>{t.footerWhatsapp}</span>
              </a>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-5 text-xs font-medium text-neutral-400">
            {siteConfig.facebookUrl && (
              <a href={siteConfig.facebookUrl} target="_blank" rel="noopener noreferrer" className="hover:text-white">
                Facebook
              </a>
            )}
            {siteConfig.instagramUrl && (
              <a href={siteConfig.instagramUrl} target="_blank" rel="noopener noreferrer" className="hover:text-white">
                Instagram
              </a>
            )}
            {siteConfig.tiktokUrl && (
              <a href={siteConfig.tiktokUrl} target="_blank" rel="noopener noreferrer" className="hover:text-white">
                TikTok
              </a>
            )}
            {siteConfig.youtubeUrl && (
              <a href={siteConfig.youtubeUrl} target="_blank" rel="noopener noreferrer" className="hover:text-white">
                YouTube
              </a>
            )}
            <button
              type="button"
              onClick={onOpenAdmin}
              aria-label={t.adminLockAria}
              title={t.adminLockAria}
              className="p-2 rounded-lg text-neutral-600 hover:text-[#F5B800] hover:bg-white/5 transition-colors cursor-pointer"
            >
              <Lock className="w-4 h-4" />
            </button>
          </div>
        </div>
      </footer>

      {/* Gallery Lightbox Modal */}
      {selectedLightbox && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setSelectedLightbox(null)}
        >
          <div
            className="max-w-3xl w-full rounded-xl bg-[#171A21] border border-white/15 overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/10">
              <div className="font-bold text-white text-sm sm:text-base">
                {pickText(language, selectedLightbox.title, selectedLightbox.titleEn)}
              </div>
              <button
                type="button"
                onClick={() => setSelectedLightbox(null)}
                aria-label="Close"
                className="p-2 rounded-lg text-neutral-400 hover:text-white hover:bg-white/5 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="aspect-[16/10] bg-[#0E1014]">
              <MediaImage
                src={selectedLightbox.imageUrl}
                alt={pickText(language, selectedLightbox.title, selectedLightbox.titleEn)}
                className="w-full h-full object-contain"
              />
            </div>
            <div className="p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="text-xs font-mono-num text-[#F5B800]">
                  {pickText(language, selectedLightbox.carModel, selectedLightbox.carModelEn)} ·{' '}
                  {pickText(language, selectedLightbox.durationHours, selectedLightbox.durationHoursEn)} ·{' '}
                  {pickText(language, selectedLightbox.metalGaugeUm, selectedLightbox.metalGaugeUmEn)}
                </div>
                <p className="text-sm text-neutral-300">
                  {pickText(language, selectedLightbox.summary, selectedLightbox.summaryEn)}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setSelectedLightbox(null);
                  scrollToBooking();
                }}
                className="px-5 py-2.5 bg-[#F5B800] text-[#0E1014] text-xs font-bold rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
              >
                {t.bookSimilar}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
