export type Language = 'ar' | 'en';
export type ClientSegment = 'B2B' | 'B2C' | 'CHASSIS' | 'DEMO';
export type GalleryCategory = 'classic' | 'modern' | 'chassis' | 'equipment' | 'specialized';
export type BookingStatus = 'waitlist' | 'confirmed' | 'in_progress' | 'completed' | 'cancelled';
export type PaymentMethodId = 'instapay' | 'vodafone_cash' | 'fawry' | 'card' | 'cash_on_site';
export type PaymentStatus = 'unpaid' | 'pending_verification' | 'deposit_paid' | 'paid_full';
export type AiToolMode =
  | 'marketing'
  | 'pricing'
  | 'content'
  | 'sales'
  | 'social_pack'
  | 'translate_bilingual';

export interface SiteConfig {
  brandName: string;
  brandNameEn?: string;
  brandTagline: string;
  brandTaglineEn?: string;
  heroTitle: string;
  heroTitleEn?: string;
  heroSubtitle: string;
  heroSubtitleEn?: string;
  heroImageUrl: string;
  isCurrentMonthFull: boolean;
  scarcityTitle: string;
  scarcityTitleEn?: string;
  scarcitySubtitle: string;
  scarcitySubtitleEn?: string;
  waitlistMonthLabel: string;
  waitlistMonthLabelEn?: string;
  phone: string;
  whatsapp: string;
  whatsappTemplate: string;
  email: string;
  serviceAreas: string;
  serviceAreasEn?: string;
  facebookUrl: string;
  instagramUrl: string;
  tiktokUrl: string;
  youtubeUrl: string;
  depositAmountEgp: number;
  enabledGateways: PaymentMethodId[];
  instapayHandle: string;
  vodafoneCashNumber: string;
  fawryMerchantCode: string;
  paymobIframeUrl: string;
}

export interface ServicePackage {
  id: string;
  title: string;
  titleEn?: string;
  subtitle: string;
  subtitleEn?: string;
  segment: ClientSegment;
  priceMin: number;
  priceMax: number;
  depositAmount: number;
  durationLabel: string;
  durationLabelEn?: string;
  features: string[];
  featuresEn?: string[];
  imageUrl: string;
  isFeatured: boolean;
  isActive: boolean;
  sortOrder: number;
}

export interface GalleryItem {
  id: string;
  title: string;
  titleEn?: string;
  category: GalleryCategory;
  carModel: string;
  carModelEn?: string;
  durationHours: string;
  durationHoursEn?: string;
  metalGaugeUm: string;
  metalGaugeUmEn?: string;
  summary: string;
  summaryEn?: string;
  imageUrl: string;
  isActive: boolean;
  sortOrder: number;
}

export interface BeforeAfterPair {
  id: string;
  titleAr: string;
  titleEn: string;
  subtitleAr: string;
  subtitleEn: string;
  beforeImageUrl: string;
  afterImageUrl: string;
  beforeLabelAr: string;
  beforeLabelEn: string;
  afterLabelAr: string;
  afterLabelEn: string;
  durationBadgeAr: string;
  durationBadgeEn: string;
  gaugeSpec: string;
  isActive: boolean;
  sortOrder: number;
}

export interface BookingRecord {
  id: string;
  referenceCode: string;
  customerName: string;
  phone: string;
  clientType: 'B2B' | 'B2C';
  vehicleModel: string;
  area: string;
  serviceId: string;
  serviceTitle: string;
  preferredWindow: string;
  notes?: string;
  status: BookingStatus;
  paymentMethod: PaymentMethodId;
  paymentStatus: PaymentStatus;
  paymentReference?: string;
  depositAmountEgp: number;
  quotedPriceEgp: number;
  loyaltyStampCount?: number;
  createdAt?: unknown;
  updatedAt?: unknown;
}

export interface LaunchStep {
  id: string;
  week: string;
  title: string;
  details: string;
  completed: boolean;
}

export interface AdminSettings {
  capitalMinEgp: number;
  capitalMaxEgp: number;
  directCostPerCarEgp: number;
  targetMonthlyCars: number;
  paymobMerchantId: string;
  paymobIntegrationId: string;
  fawryMerchantId: string;
  stripePublishableKey: string;
  webhookCallbackUrl: string;
  launchChecklist: LaunchStep[];
}

export interface SocialIntegrationConfig {
  automationWebhookUrl: string;
  metaPageId: string;
  metaAccessToken: string;
  instagramAccountId: string;
  tiktokWebhookUrl: string;
  whatsappMode: 'wa_me_queue' | 'webhook' | 'cloud_api';
  whatsappWebhookUrl: string;
  whatsappPhoneNumberId: string;
  whatsappAccessToken: string;
  defaultHashtags: string;
}

export interface SocialPostRecord {
  id: string;
  title: string;
  channels: string[];
  caption: string;
  mediaType: 'text' | 'poster' | 'video';
  status: 'published' | 'scheduled' | 'queued';
  scheduleAt?: string;
  createdAt: string;
}

export type SimulationSubjectType = 'full_car' | 'single_part';
export type SimulationTargetMode = 'bare_metal' | 'primer_72h' | 'gloss_paint' | 'powder_coat';

export type InspectionStatus = 'draft' | 'uploading' | 'frames_extracted' | 'completed' | 'failed';
export type DeviationSeverity = 'green' | 'yellow' | 'red';

export type InspectionZoneId =
  | 'front_bumper'
  | 'hood'
  | 'roof'
  | 'trunk'
  | 'left_fender'
  | 'left_doors'
  | 'right_fender'
  | 'right_doors'
  | 'chassis_rails'
  | 'wheels_arches';

export interface InspectionZoneDeviation {
  zoneId: InspectionZoneId;
  labelAr: string;
  labelEn: string;
  deviationMm: number;
  severity: DeviationSeverity;
  diagnosisAr: string;
  diagnosisEn: string;
}

export interface InspectionFrameInfo {
  id: string;
  filename: string;
  laplacianVariance: number;
  sharp: boolean;
  markersDetected: number[];
  dataUrl?: string;
}

export interface InspectionReportData {
  status: 'completed';
  max_deviation_mm: number;
  tolerance_threshold_mm: number;
  affected_surface_percent: number;
  verdict: string;
  verdictEn: string;
  engineUsed: string;
  analyzedAt: string;
  zones: InspectionZoneDeviation[];
}

export interface InspectionTicket {
  id: string;
  ticketCode: string;
  customerName: string;
  phone: string;
  make: string;
  model: string;
  year: string;
  vin: string;
  referenceMesh: string;
  toleranceMm: number;
  surfacePrepConfirmed: boolean;
  arucoCalibrationConfirmed: boolean;
  arucoMarkerCount: number;
  scaleFactorMmPerPx: number;
  status: InspectionStatus;
  uploadedFileName?: string;
  uploadedChunks: number;
  totalChunks: number;
  totalExtractedFrames: number;
  sharpFramesCount: number;
  rejectedBlurryCount: number;
  frames: InspectionFrameInfo[];
  hasExternalGlb?: boolean;
  report?: InspectionReportData;
  createdAt: string;
  updatedAt: string;
}

export interface AiCampaignRecord {
  id: string;
  toolType: AiToolMode;
  title: string;
  promptSummary: string;
  outputText: string;
  channel?: string;
  createdBy: string;
  createdAt?: unknown;
}

export interface MediaAssetOption {
  label: string;
  labelEn: string;
  url: string;
  category: string;
}

export const PROJECT_MEDIA_ASSETS: MediaAssetOption[] = [
  {
    label: 'الوحدة المتنقلة + مرسيدس حديثة (رئيسية)',
    labelEn: 'Mobile Unit + Modern Mercedes (Hero)',
    url: '/assets/aistudio/image_be612d0b_8032721b.jpg',
    category: 'رئيسية',
  },
  {
    label: 'تنظيف وتجديد الجنوط والكليبرات',
    labelEn: 'Alloy Wheels & Brake Calipers Blasting',
    url: '/assets/aistudio/image_2e4de1f_5adc82e8.jpg',
    category: 'تخصصي',
  },
  {
    label: 'تنظيف حوض الموتور وبلوك المحرك بالسفع الرطب',
    labelEn: 'Engine Bay & Aluminum Block Wet Blasting',
    url: '/assets/aistudio/image_8b17f024_d44120c6.jpg',
    category: 'تخصصي',
  },
  {
    label: 'تجديد شاسيهات الموتوسيكلات وسيارات الـ 4x4',
    labelEn: 'Motorcycle Frames & 4x4 Chassis Restoration',
    url: '/assets/aistudio/image_1c4c2a2e_55f05e7c.jpg',
    category: 'شاسيه',
  },
  {
    label: 'مرسيدس كلاسيك W123 نصف مقشور صاج',
    labelEn: 'Mercedes Classic W123 Half Stripped to Bare Metal',
    url: '/assets/aistudio/image_d77aa4e3_b97f2867.jpg',
    category: 'كلاسيك',
  },
  {
    label: 'قياس سُمك الصاج 85 ميكرون على الكبوت',
    labelEn: 'Digital 85 µm Factory Steel Gauge Proof',
    url: '/assets/aistudio/image_76088160_50427a43.jpg',
    category: 'تقنية',
  },
  {
    label: 'تجربة الأمان 100% على علبة ألومنيوم رقيقة',
    labelEn: '100% Safety Test on Thin Aluminum Can',
    url: '/assets/aistudio/image_ed49ba41_3107c0bd.jpg',
    category: 'تقنية',
  },
  {
    label: 'تنظيف صدأ الشاسيه والعفشة والبلوكات',
    labelEn: 'Chassis, Suspension & Rust Removal',
    url: '/assets/aistudio/image_58bf47ec_eac7d6a4.jpg',
    category: 'شاسيه',
  },
  {
    label: 'مرسيدس C-Class مقشورة بالكامل على الصاج',
    labelEn: 'Mercedes C-Class Full Bare Metal Strip',
    url: '/assets/aistudio/image_c8d454f4_063889d3.jpg',
    category: 'حديثة',
  },
  {
    label: 'مرسيدس كلاسيك مقشورة بالكامل على الصاج',
    labelEn: 'Mercedes Classic Full Bare Metal Finish',
    url: '/assets/aistudio/image_c85253fd_7af27f2c.jpg',
    category: 'كلاسيك',
  },
  {
    label: 'المقارنة: الصاروخ (5 أيام) مقابل فابريكا بلاست (3 ساعات)',
    labelEn: 'Comparison: Grinder (5 Days) vs Fabrika Blast (3 Hours)',
    url: '/assets/aistudio/image_a7e999ee_a9793cb7.jpg',
    category: 'تسويق',
  },
  {
    label: 'عرض مراكز السمكرة والدهان — استلم في 3 ساعات',
    labelEn: 'Body Shop B2B Offer — 3-Hour Turnaround',
    url: '/assets/aistudio/image_65213fa5_2404c5cf.jpg',
    category: 'B2B',
  },
  {
    label: 'بوستر قائمة الانتظار واكتمال جدول الشهر',
    labelEn: 'Monthly VIP Waitlist Poster',
    url: '/assets/aistudio/image_194ae719_91d3af32.jpg',
    category: 'حصرية',
  },
  {
    label: 'تقويم الحجوزات الشهري (مكتمل 100%)',
    labelEn: 'Monthly Booking Calendar (100% Full)',
    url: '/assets/aistudio/image_bef1eea3_d714aa8d.jpg',
    category: 'حصرية',
  },
  {
    label: 'إنفوجرافيك الخامات الآمنة وفوائد السفع الرطب',
    labelEn: 'Safe Media & Wet Blasting Benefits Infographic',
    url: '/assets/aistudio/image_920a5b96_599bad4f.jpg',
    category: 'تقنية',
  },
  {
    label: 'المقطورة المتنقلة المستقلة — صورة جانبية',
    labelEn: 'Self-Contained Mobile Trailer — Side View',
    url: '/assets/aistudio/image_afe889e4_676c1f1b.jpg',
    category: 'معدات',
  },
  {
    label: 'المقطورة المتنقلة المستقلة — لقطة مقربة',
    labelEn: 'Self-Contained Mobile Trailer — Close Up',
    url: '/assets/aistudio/image_ca44b12a_0eb8fede.jpg',
    category: 'معدات',
  },
  {
    label: 'فني السفع الرطب أثناء تقشير باب سيارة حديثة',
    labelEn: 'Technician Stripping Modern Sedan Door',
    url: '/assets/aistudio/image_ad2edd48_7de20499.jpg',
    category: 'تنفيذ',
  },
  {
    label: 'فني السفع الرطب أثناء تقشير سيارة كلاسيكية',
    labelEn: 'Technician Stripping Classic Vehicle',
    url: '/assets/aistudio/image_85e05fa7_b1bb4ea7.jpg',
    category: 'كلاسيك',
  },
  {
    label: 'تغطية وعزل سيارة BMW حديثة قبل السفع',
    labelEn: 'Masking & Protecting Modern BMW Prior to Blasting',
    url: '/assets/aistudio/image_bd7d902c_2bbe60d5.jpg',
    category: 'تنفيذ',
  },
  {
    label: 'تغطية وعزل سيارة مرسيدس كلاسيك بالكرتون والمشمع',
    labelEn: 'Classic Mercedes Masking & Floor Tarp Setup',
    url: '/assets/aistudio/image_2d2ce69_030f4097.jpg',
    category: 'تنفيذ',
  },
  {
    label: 'الشعار الرسمي فابريكا بلاست',
    labelEn: 'Official Fabrika Blast Emblem',
    url: '/assets/aistudio/image_58acf0e1_af8c2f91.jpg',
    category: 'هوية',
  },
  {
    label: 'كارت العمل الرسمي (الأمام والخلف)',
    labelEn: 'Official Business Card (Front & Back)',
    url: '/assets/aistudio/image_6df1e240_98977b74.jpg',
    category: 'هوية',
  },
];
