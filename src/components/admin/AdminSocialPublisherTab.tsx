import { useEffect, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  Film,
  Image as ImageIcon,
  Loader2,
  MessageCircle,
  Save,
  Send,
  Share2,
  Sparkles,
  Users,
  Video,
  Wand2,
} from 'lucide-react';
import { usePlatform } from '../../context/PlatformContext';
import { getApiUrl, resolveAssetUrl } from '../../lib/apiBase';
import { PROJECT_MEDIA_ASSETS, SocialIntegrationConfig } from '../../types/platform';

interface VideoScene {
  durationSec: number;
  titleAr: string;
  titleEn: string;
  overlayTextAr: string;
  overlayTextEn: string;
}

interface SocialPackResult {
  facebookAr: string;
  facebookEn: string;
  instagramCaption: string;
  tiktokCaption: string;
  whatsappBroadcast: string;
  posterHeadline: string;
  posterSubline: string;
  posterBadge: string;
  posterCta: string;
  videoScenes: VideoScene[];
}

const DEFAULT_PACK: SocialPackResult = {
  facebookAr:
    'أعد سيارتك للصاج الأصلي (85 ميكرون) في 3 ساعات فقط بدون صنفرة أو صاروخ أو تمويج للصاج! وحدة فابريكا بلاست المتنقلة تصل إلى ورشتك في القاهرة والجيزة.',
  facebookEn:
    'Strip your vehicle down to clean 85 µm factory bare metal in 3 hours — zero sanding, zero warping! Book Fabrika Blast mobile unit across Cairo & Giza.',
  instagramCaption:
    'لا صاروخ ولا صنفرة بعد اليوم! تقشير كامل على الصاج الأصلي مع حماية 72 ساعة ضد الصدأ.\n#فابريكا_بلاست #FabrikaBlast #WetBlasting',
  tiktokCaption:
    'شاهد إزالة 5 طبقات بوية ومعجون في ثوانٍ بدون خدش الصاج الأصلي! احجز دورك الآن: 01025039382',
  whatsappBroadcast:
    'مرحباً من فابريكا بلاست! نقدم لكم أول وحدة سفع رطب متنقلة في القاهرة والجيزة لتقشير السيارة بالكامل على الصاج الأصلي في 3 ساعات فقط. متاح حجز تجربة مجانية لمراكز السمكرة على 01025039382.',
  posterHeadline: 'إعادة السيارة للصاج الأصلي في 3 ساعات',
  posterSubline: 'سفع رطب آمن 100% بالصودا والزجاج الناعم — بدون صنفرة أو تمويج',
  posterBadge: '85 µm · حماية 72 ساعة',
  posterCta: 'احجز الآن — خدمة متنقلة 01025039382',
  videoScenes: [
    {
      durationSec: 3,
      titleAr: 'المشكلة: الصاروخ يدمر الصاج',
      titleEn: 'Problem: Grinders Warp Metal',
      overlayTextAr: 'وداعاً لتلف الصاج والغبار لمدة 5 أيام',
      overlayTextEn: 'Say Goodbye to 5 Days of Sanding Dust',
    },
    {
      durationSec: 3,
      titleAr: 'الحل: السفع الرطب من فابريكا بلاست',
      titleEn: 'Solution: Fabrika Wet Blasting',
      overlayTextAr: 'تقشير كامل في 3 ساعات فقط داخل ورشتك',
      overlayTextEn: 'Full Bare Metal Strip in Just 3 Hours',
    },
    {
      durationSec: 3,
      titleAr: 'سُمك فابريكا 85 ميكرون مضمون',
      titleEn: '85 µm Factory Steel Preserved',
      overlayTextAr: 'صفر حرارة + مانع صدأ لمدة 72 ساعة',
      overlayTextEn: 'Zero Heat + 72-Hour Rust Shield',
    },
    {
      durationSec: 3,
      titleAr: 'احجز وحدتك المتنقلة الآن',
      titleEn: 'Book Mobile Unit Today',
      overlayTextAr: 'القاهرة والجيزة · واتساب 01025039382',
      overlayTextEn: 'Cairo & Giza · WhatsApp 01025039382',
    },
  ],
};

function loadHtmlImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = (err) => reject(err);
    img.src = resolveAssetUrl(src);
  });
}

export function AdminSocialPublisherTab() {
  const {
    language,
    siteConfig,
    bookings,
    socialIntegrations,
    socialPosts,
    getAuthToken,
    saveSocialIntegrations,
    addSocialPostRecord,
  } = usePlatform();

  const [topic, setTopic] = useState(
    'تنظيف وتجديد الجنوط وحوض الموتور وتقشير هيكل السيارة للصاج الأصلي 85 ميكرون في 3 ساعات'
  );
  const [audience, setAudience] = useState('مراكز السمكرة والدهان وملاك السيارات الكلاسيكية والمعدلة');
  const [pack, setPack] = useState<SocialPackResult>(DEFAULT_PACK);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [aiError, setAiError] = useState('');

  // Poster & Video media selectors
  const [posterMode, setPosterMode] = useState<'ai' | 'canvas'>('ai');
  const [posterPhotoUrl, setPosterPhotoUrl] = useState(PROJECT_MEDIA_ASSETS[1].url);
  const [posterDataUrl, setPosterDataUrl] = useState<string>('');
  const [renderingPoster, setRenderingPoster] = useState(false);

  // AI Image Studio state
  const [aiImagePrompt, setAiImagePrompt] = useState(
    'تحويل نصف كبوت سيارة كلاسيكية من الصدأ والطلاء المتقشر إلى صاج معدني لامع 100% باستخدام السفع الرطب، إضاءة ورشة درامية احترافية'
  );
  const [aiImageModel, setAiImageModel] = useState<'gemini-3.1-flash-lite-image' | 'gemini-nano-banana-3'>(
    'gemini-3.1-flash-lite-image'
  );
  const [aiImageRatio, setAiImageRatio] = useState<'4:5' | '1:1' | '9:16' | '16:9'>('4:5');
  const [aiImageSize, setAiImageSize] = useState<'1K' | '2K'>('1K');
  const [useRefForAiImage, setUseRefForAiImage] = useState(true);
  const [generatingAiImage, setGeneratingAiImage] = useState(false);

  // Short Video Studio state
  const [videoMode, setVideoMode] = useState<'ai' | 'canvas'>('ai');
  const [videoScenePhotos, setVideoScenePhotos] = useState<string[]>([
    PROJECT_MEDIA_ASSETS[10].url,
    PROJECT_MEDIA_ASSETS[0].url,
    PROJECT_MEDIA_ASSETS[5].url,
    PROJECT_MEDIA_ASSETS[1].url,
  ]);
  const [videoBlobUrl, setVideoBlobUrl] = useState<string>('');
  const [videoFileExt, setVideoFileExt] = useState<'mp4' | 'webm'>('mp4');
  const [renderingVideo, setRenderingVideo] = useState(false);
  const [videoProgress, setVideoProgress] = useState(0);

  // AI Video Studio state (Omni Flash)
  const [aiVideoPrompt, setAiVideoPrompt] = useState(
    'فني فابريكا بلاست يوجه مسدس السفع الرطب نحو باب سيارة، فتتقشر طبقات الطلاء القديمة والصدأ فوراً ليظهر الصاج الفابريكا اللامع بحركة كاميرا سينمائية بطيئة'
  );
  const [aiVideoRatio, setAiVideoRatio] = useState<'9:16' | '16:9'>('9:16');
  const [aiVideoDuration, setAiVideoDuration] = useState<'5s' | '8s' | '10s'>('8s');
  const [aiVideoResolution, setAiVideoResolution] = useState<'720p' | '1080p'>('720p');
  const [aiVideoRefUrl, setAiVideoRefUrl] = useState<string>(PROJECT_MEDIA_ASSETS[1].url);
  const [generatingAiVideo, setGeneratingAiVideo] = useState(false);

  // Publishing controls
  const [selectedChannels, setSelectedChannels] = useState<string[]>(['Facebook', 'Instagram', 'TikTok']);
  const [activeCaptionPlatform, setActiveCaptionPlatform] = useState<
    'facebookAr' | 'facebookEn' | 'instagramCaption' | 'tiktokCaption' | 'whatsappBroadcast'
  >('facebookAr');
  const [postTitle, setPostTitle] = useState('حملة فابريكا بلاست — الصاج الأصلي في 3 ساعات');
  const [scheduleAt, setScheduleAt] = useState('');
  const [publishing, setPublishing] = useState(false);
  const [publishFeedback, setPublishFeedback] = useState('');

  // Integrations config
  const [integDraft, setIntegDraft] = useState<SocialIntegrationConfig>(socialIntegrations);
  const [savingInteg, setSavingInteg] = useState(false);
  const [savedInteg, setSavedInteg] = useState(false);

  // WhatsApp Marketing Dispatcher
  const [waCustomNumbers, setWaCustomNumbers] = useState('');
  const [waSending, setWaSending] = useState(false);
  const [waLinksResult, setWaLinksResult] = useState<Array<{ phone: string; status: string; waLink: string }>>([]);
  const [copiedKey, setCopiedKey] = useState('');

  const posterCanvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    setIntegDraft(socialIntegrations);
  }, [socialIntegrations]);

  const handleGeneratePack = async () => {
    setGeneratingAi(true);
    setAiError('');
    try {
      const token = await getAuthToken();
      if (!token) throw new Error('يرجى تسجيل الدخول أولاً.');
      const resp = await fetch(getApiUrl('/api/ai/generate'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          mode: 'social_pack',
          payload: { topic, audience, phone: siteConfig.phone },
        }),
      });
      const data = (await resp.json()) as { structured?: SocialPackResult; error?: string };
      if (!resp.ok || !data.structured) {
        throw new Error(data.error || 'تعذر توليد حزمة المحتوى بالذكاء الاصطناعي.');
      }
      setPack(data.structured);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'حدث خطأ.');
    } finally {
      setGeneratingAi(false);
    }
  };

  // Render high-res branded PNG poster using Canvas
  const renderPosterImage = async () => {
    setRenderingPoster(true);
    try {
      const canvas = posterCanvasRef.current || document.createElement('canvas');
      canvas.width = 1080;
      canvas.height = 1350;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      ctx.fillStyle = '#0E1014';
      ctx.fillRect(0, 0, 1080, 1350);

      try {
        const img = await loadHtmlImage(posterPhotoUrl);
        const scale = Math.max(1080 / img.width, 920 / img.height);
        const drawW = img.width * scale;
        const drawH = img.height * scale;
        ctx.drawImage(img, (1080 - drawW) / 2, 160 + (920 - drawH) / 2, drawW, drawH);
      } catch {
        ctx.fillStyle = '#171A21';
        ctx.fillRect(0, 160, 1080, 920);
      }

      // Top Brand Header Bar
      ctx.fillStyle = '#0E1014';
      ctx.fillRect(0, 0, 1080, 175);
      ctx.fillStyle = '#F5B800';
      ctx.fillRect(0, 170, 1080, 6);

      ctx.textAlign = 'center';
      ctx.fillStyle = '#F5B800';
      ctx.font = 'bold 54px Cairo, Outfit, sans-serif';
      ctx.fillText(`${siteConfig.brandName} · FABRIKA BLAST`, 540, 82);

      ctx.fillStyle = '#D1D5DB';
      ctx.font = '600 28px Cairo, Outfit, sans-serif';
      ctx.fillText(pack.posterBadge, 540, 138);

      // Bottom Gradient & Ad Copy Card
      const grad = ctx.createLinearGradient(0, 820, 0, 1240);
      grad.addColorStop(0, 'rgba(14,16,20,0)');
      grad.addColorStop(0.45, 'rgba(14,16,20,0.92)');
      grad.addColorStop(1, 'rgba(14,16,20,1)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 820, 1080, 420);

      ctx.fillStyle = '#FFFFFF';
      ctx.font = 'bold 50px Cairo, Outfit, sans-serif';
      ctx.fillText(pack.posterHeadline.slice(0, 46), 540, 1060, 980);

      ctx.fillStyle = '#E5E7EB';
      ctx.font = '600 30px Cairo, Outfit, sans-serif';
      ctx.fillText(pack.posterSubline.slice(0, 68), 540, 1130, 960);

      // Gold CTA Footer Bar
      ctx.fillStyle = '#F5B800';
      ctx.fillRect(0, 1220, 1080, 130);
      ctx.fillStyle = '#0E1014';
      ctx.font = 'bold 38px Cairo, Outfit, sans-serif';
      ctx.fillText(pack.posterCta.slice(0, 56), 540, 1300, 980);

      setPosterDataUrl(canvas.toDataURL('image/png'));
    } finally {
      setRenderingPoster(false);
    }
  };

  // Generate AI Commercial Image via server-side Gemini Image models
  const handleGenerateAiImage = async () => {
    setGeneratingAiImage(true);
    setAiError('');
    try {
      const token = await getAuthToken();
      if (!token) throw new Error('يرجى تسجيل الدخول أولاً.');
      const resp = await fetch(getApiUrl('/api/ai/generate-image'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          prompt: aiImagePrompt,
          model: aiImageModel,
          aspectRatio: aiImageRatio,
          imageSize: aiImageSize,
          referenceAssetUrl: useRefForAiImage ? posterPhotoUrl : undefined,
        }),
      });
      const data = (await resp.json()) as { imageUrl?: string; error?: string };
      if (!resp.ok || !data.imageUrl) {
        throw new Error(data.error || 'تعذر توليد الصورة بالذكاء الاصطناعي.');
      }
      setPosterDataUrl(data.imageUrl);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'حدث خطأ أثناء توليد الصورة.');
    } finally {
      setGeneratingAiImage(false);
    }
  };

  // Generate Real AI Video via server-side Gemini Omni Flash Interactions API
  const handleGenerateAiVideo = async () => {
    setGeneratingAiVideo(true);
    setAiError('');
    setVideoBlobUrl('');
    try {
      const token = await getAuthToken();
      if (!token) throw new Error('يرجى تسجيل الدخول أولاً.');
      const resp = await fetch(getApiUrl('/api/ai/generate-video'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          prompt: aiVideoPrompt,
          aspectRatio: aiVideoRatio,
          duration: aiVideoDuration,
          resolution: aiVideoResolution,
          referenceAssetUrl: aiVideoRefUrl || undefined,
        }),
      });
      const data = (await resp.json()) as { videoUrl?: string; error?: string };
      if (!resp.ok || !data.videoUrl) {
        throw new Error(data.error || 'تعذر توليد الفيديو بالذكاء الاصطناعي.');
      }
      setVideoFileExt('mp4');
      setVideoBlobUrl(data.videoUrl);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'حدث خطأ أثناء إنتاج الفيديو.');
    } finally {
      setGeneratingAiVideo(false);
    }
  };

  // Render animated 9:16 Vertical Short Reel Video (.webm) using Canvas + MediaRecorder
  const renderShortReelVideo = async () => {
    if (typeof MediaRecorder === 'undefined') {
      setAiError('متصفحك الحالي لا يدعم تسجيل الفيديو المباشر (MediaRecorder).');
      return;
    }
    setRenderingVideo(true);
    setVideoProgress(0);
    setVideoBlobUrl('');

    try {
      const canvas = document.createElement('canvas');
      canvas.width = 720;
      canvas.height = 1280;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;

      const loadedImages = await Promise.all(
        videoScenePhotos.map((u) => loadHtmlImage(u).catch(() => null))
      );

      const stream = canvas.captureStream(30);
      const mimeType = MediaRecorder.isTypeSupported('video/webm;codecs=vp9')
        ? 'video/webm;codecs=vp9'
        : 'video/webm';
      const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 3500000 });
      const chunks: Blob[] = [];
      recorder.ondataavailable = (ev) => {
        if (ev.data.size > 0) chunks.push(ev.data);
      };

      const stopped = new Promise<void>((resolve) => {
        recorder.onstop = () => resolve();
      });

      recorder.start();

      const totalMs = 10000; // 10-second crisp vertical reel (2.5s per scene)
      const start = performance.now();
      const scenes = pack.videoScenes.slice(0, 4);

      await new Promise<void>((resolveLoop) => {
        const drawFrame = () => {
          const elapsed = performance.now() - start;
          if (elapsed >= totalMs) {
            setVideoProgress(100);
            resolveLoop();
            return;
          }

          setVideoProgress(Math.round((elapsed / totalMs) * 100));
          const sceneDuration = totalMs / Math.max(1, scenes.length);
          const idx = Math.min(scenes.length - 1, Math.floor(elapsed / sceneDuration));
          const localProgress = (elapsed % sceneDuration) / sceneDuration;
          const scene = scenes[idx] || DEFAULT_PACK.videoScenes[0];
          const img = loadedImages[idx % loadedImages.length];

          ctx.fillStyle = '#0E1014';
          ctx.fillRect(0, 0, 720, 1280);

          if (img) {
            const zoom = 1 + localProgress * 0.08;
            const scale = Math.max(720 / img.width, 1280 / img.height) * zoom;
            const drawW = img.width * scale;
            const drawH = img.height * scale;
            ctx.drawImage(img, (720 - drawW) / 2, (1280 - drawH) / 2, drawW, drawH);
          }

          // Top & bottom scrims
          const topGrad = ctx.createLinearGradient(0, 0, 0, 320);
          topGrad.addColorStop(0, 'rgba(14,16,20,0.92)');
          topGrad.addColorStop(1, 'rgba(14,16,20,0)');
          ctx.fillStyle = topGrad;
          ctx.fillRect(0, 0, 720, 320);

          const botGrad = ctx.createLinearGradient(0, 820, 0, 1280);
          botGrad.addColorStop(0, 'rgba(14,16,20,0)');
          botGrad.addColorStop(0.5, 'rgba(14,16,20,0.92)');
          botGrad.addColorStop(1, 'rgba(14,16,20,1)');
          ctx.fillStyle = botGrad;
          ctx.fillRect(0, 820, 720, 460);

          // Brand badge
          ctx.fillStyle = '#F5B800';
          ctx.fillRect(48, 56, 624, 6);
          ctx.textAlign = 'center';
          ctx.font = 'bold 34px Cairo, Outfit, sans-serif';
          ctx.fillText('FABRIKA BLAST · فابريكا بلاست', 360, 118);

          // Scene Headline + Overlay
          ctx.fillStyle = '#F5B800';
          ctx.font = 'bold 38px Cairo, Outfit, sans-serif';
          ctx.fillText(language === 'en' ? scene.titleEn : scene.titleAr, 360, 1020, 640);

          ctx.fillStyle = '#FFFFFF';
          ctx.font = '600 28px Cairo, Outfit, sans-serif';
          ctx.fillText(language === 'en' ? scene.overlayTextEn : scene.overlayTextAr, 360, 1085, 640);

          // Footer CTA
          ctx.fillStyle = '#F5B800';
          ctx.fillRect(48, 1150, 624, 72);
          ctx.fillStyle = '#0E1014';
          ctx.font = 'bold 30px Cairo, Outfit, sans-serif';
          ctx.fillText(`WhatsApp: ${siteConfig.phone}`, 360, 1196);

          // Progress bar
          ctx.fillStyle = 'rgba(255,255,255,0.2)';
          ctx.fillRect(48, 1244, 624, 6);
          ctx.fillStyle = '#F5B800';
          ctx.fillRect(48, 1244, 624 * (elapsed / totalMs), 6);

          requestAnimationFrame(drawFrame);
        };
        requestAnimationFrame(drawFrame);
      });

      recorder.stop();
      await stopped;

      const blob = new Blob(chunks, { type: mimeType });
      setVideoFileExt('webm');
      setVideoBlobUrl(URL.createObjectURL(blob));
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'تعذر إنشاء الفيديو القصير.');
    } finally {
      setRenderingVideo(false);
    }
  };

  const toggleChannel = (ch: string) => {
    setSelectedChannels((prev) =>
      prev.includes(ch) ? (prev.length > 1 ? prev.filter((x) => x !== ch) : prev) : [...prev, ch]
    );
  };

  const handlePublishSocial = async () => {
    setPublishing(true);
    setPublishFeedback('');
    try {
      const token = await getAuthToken();
      if (!token) throw new Error('يرجى تسجيل الدخول أولاً.');
      const resp = await fetch(getApiUrl('/api/integrations/publish-social'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          channels: selectedChannels,
          title: postTitle,
          caption: `${pack[activeCaptionPlatform]}\n\n${integDraft.defaultHashtags}`,
          mediaType: videoBlobUrl ? 'video' : posterDataUrl ? 'poster' : 'text',
          imageUrl: posterPhotoUrl,
          webhookUrl: integDraft.automationWebhookUrl,
          metaPageId: integDraft.metaPageId,
          metaAccessToken: integDraft.metaAccessToken,
          scheduleAt: scheduleAt || undefined,
        }),
      });
      const data = (await resp.json()) as {
        ok?: boolean;
        postRecord?: {
          id: string;
          title: string;
          channels: string[];
          caption: string;
          mediaType: 'text' | 'poster' | 'video';
          status: 'published' | 'scheduled' | 'queued';
          createdAt: string;
        };
        dispatchResults?: Array<{ target: string; status: string; detail: string }>;
        error?: string;
      };
      if (!resp.ok) throw new Error(data.error || 'تعذر تنفيذ النشر.');
      if (data.postRecord) {
        await addSocialPostRecord(data.postRecord);
      }
      const dispatchSummary =
        data.dispatchResults && data.dispatchResults.length > 0
          ? data.dispatchResults.map((d) => `${d.target}: ${d.status}`).join(' | ')
          : 'تم تسجيل الحملة في قائمة النشر الذاتي.';
      setPublishFeedback(dispatchSummary);
    } catch (err) {
      setPublishFeedback(err instanceof Error ? err.message : 'فشل الإرسال.');
    } finally {
      setPublishing(false);
    }
  };

  const handleSaveIntegrations = async () => {
    setSavingInteg(true);
    try {
      await saveSocialIntegrations(integDraft);
      setSavedInteg(true);
      setTimeout(() => setSavedInteg(false), 2500);
    } finally {
      setSavingInteg(false);
    }
  };

  const handleWhatsappCampaign = async () => {
    setWaSending(true);
    setWaLinksResult([]);
    try {
      const token = await getAuthToken();
      if (!token) throw new Error('يرجى تسجيل الدخول أولاً.');
      const fromBookings = bookings.map((b) => b.phone).filter(Boolean);
      const manual = waCustomNumbers
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean);
      const recipients = Array.from(new Set([...manual, ...fromBookings]));

      if (recipients.length === 0) {
        recipients.push(siteConfig.phone);
      }

      const resp = await fetch(getApiUrl('/api/integrations/send-whatsapp'), {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          recipients,
          message: pack.whatsappBroadcast,
          mode: integDraft.whatsappMode,
          webhookUrl: integDraft.whatsappWebhookUrl,
          phoneNumberId: integDraft.whatsappPhoneNumberId,
          accessToken: integDraft.whatsappAccessToken,
        }),
      });
      const data = (await resp.json()) as {
        results?: Array<{ phone: string; status: string; waLink: string }>;
        error?: string;
      };
      if (!resp.ok) throw new Error(data.error || 'تعذر تشغيل حملة الواتساب.');
      setWaLinksResult(data.results || []);
    } catch (err) {
      setAiError(err instanceof Error ? err.message : 'فشل إرسال الواتساب.');
    } finally {
      setWaSending(false);
    }
  };

  const handleCopy = async (key: string, txt: string) => {
    try {
      await navigator.clipboard.writeText(txt);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div className="space-y-8">
      {/* 1. AI Multi-Format Content Pack Generator */}
      <div className="p-6 rounded-xl bg-[#171A21] border border-white/10 space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div>
            <h2 className="text-base font-bold text-white">
              استوديو صناعة المحتوى بالذكاء الاصطناعي (نص + صورة بوستر + فيديو قصير)
            </h2>
            <p className="text-xs text-neutral-400">
              توليد نصوص السوشيال ميديا ثنائية اللغة + تصميم بوستر إعلاني PNG + إنتاج فيديو ريلز عمودي 9:16
            </p>
          </div>
          <button
            type="button"
            onClick={handleGeneratePack}
            disabled={generatingAi}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-[#F5B800] text-[#0E1014] text-xs font-bold hover:bg-[#ffd033] disabled:opacity-60 cursor-pointer"
          >
            <Sparkles className="w-4 h-4" />
            <span>{generatingAi ? 'جاري التوليد الذكي...' : 'توليد حزمة محتوى كاملة بـ AI'}</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="space-y-1">
            <label className="text-xs text-neutral-400">فكرة الحملة أو الخدمة</label>
            <input
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white"
            />
          </div>
          <div className="space-y-1">
            <label className="text-xs text-neutral-400">الجمهور المستهدف</label>
            <input
              type="text"
              value={audience}
              onChange={(e) => setAudience(e.target.value)}
              className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white"
            />
          </div>
        </div>

        {aiError && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
            {aiError}
          </div>
        )}

        {/* Editable Text Channels */}
        <div className="space-y-3">
          <div className="flex flex-wrap gap-1.5 p-1 bg-[#0E1014] border border-white/10 rounded-lg">
            {(
              [
                { id: 'facebookAr', label: 'فيسبوك (عربي)' },
                { id: 'facebookEn', label: 'Facebook (EN)' },
                { id: 'instagramCaption', label: 'Instagram' },
                { id: 'tiktokCaption', label: 'TikTok' },
                { id: 'whatsappBroadcast', label: 'رسالة واتساب جماعية' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => setActiveCaptionPlatform(tab.id)}
                className={`px-3 py-1.5 text-xs font-semibold rounded-md cursor-pointer ${
                  activeCaptionPlatform === tab.id ? 'bg-[#F5B800] text-[#0E1014]' : 'text-neutral-300'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div className="relative">
            <textarea
              rows={3}
              value={pack[activeCaptionPlatform]}
              onChange={(e) => setPack({ ...pack, [activeCaptionPlatform]: e.target.value })}
              className="w-full p-3.5 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white leading-relaxed"
            />
            <button
              type="button"
              onClick={() => handleCopy(activeCaptionPlatform, pack[activeCaptionPlatform])}
              className="mt-2 inline-flex items-center gap-1.5 px-3 py-1.5 rounded bg-white/10 text-xs text-white cursor-pointer"
            >
              {copiedKey === activeCaptionPlatform ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Copy className="w-3.5 h-3.5" />
              )}
              <span>{copiedKey === activeCaptionPlatform ? 'تم النسخ' : 'نسخ النص'}</span>
            </button>
          </div>
        </div>

        {/* AI Image & Poster Studio + AI Video & Short Reel Studio */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pt-4 border-t border-white/10">
          {/* Image / Poster Studio */}
          <div className="p-4 rounded-xl bg-[#0E1014] border border-white/10 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <ImageIcon className="w-4 h-4 text-[#F5B800]" />
                <span>استوديو الصور والبوسترات الإعلانية</span>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#171A21] border border-white/10 text-[11px]">
                <button
                  type="button"
                  onClick={() => setPosterMode('ai')}
                  className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                    posterMode === 'ai' ? 'bg-[#F5B800] text-[#0E1014]' : 'text-neutral-400'
                  }`}
                >
                  توليد AI حقيقي
                </button>
                <button
                  type="button"
                  onClick={() => setPosterMode('canvas')}
                  className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                    posterMode === 'canvas' ? 'bg-[#F5B800] text-[#0E1014]' : 'text-neutral-400'
                  }`}
                >
                  بوستر نصي PNG
                </button>
              </div>
            </div>

            {posterMode === 'ai' ? (
              <div className="space-y-3 text-xs">
                <div className="space-y-1">
                  <label className="text-neutral-400">وصف الصورة الإعلانية المطلوبة (AI Prompt)</label>
                  <textarea
                    rows={2}
                    value={aiImagePrompt}
                    onChange={(e) => setAiImagePrompt(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#171A21] border border-white/15 text-white leading-relaxed"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <label className="text-neutral-400">النموذج</label>
                    <select
                      value={aiImageModel}
                      onChange={(e) =>
                        setAiImageModel(e.target.value as 'gemini-3.1-flash-lite-image' | 'gemini-nano-banana-3')
                      }
                      className="w-full px-2 py-2 rounded-lg bg-[#171A21] border border-white/15 text-white"
                    >
                      <option value="gemini-3.1-flash-lite-image">Gemini Image سريع</option>
                      <option value="gemini-nano-banana-3">Nano Banana 3 (فائق الدقة)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-neutral-400">المقاس</label>
                    <select
                      value={aiImageRatio}
                      onChange={(e) => setAiImageRatio(e.target.value as '4:5' | '1:1' | '9:16' | '16:9')}
                      className="w-full px-2 py-2 rounded-lg bg-[#171A21] border border-white/15 text-white font-mono-num"
                    >
                      <option value="4:5">4:5 (Instagram / FB)</option>
                      <option value="1:1">1:1 (Square)</option>
                      <option value="9:16">9:16 (Stories / Reels)</option>
                      <option value="16:9">16:9 (Banner / YT)</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-neutral-400">الجودة</label>
                    <select
                      value={aiImageSize}
                      disabled={aiImageModel !== 'gemini-nano-banana-3'}
                      onChange={(e) => setAiImageSize(e.target.value as '1K' | '2K')}
                      className="w-full px-2 py-2 rounded-lg bg-[#171A21] border border-white/15 text-white font-mono-num disabled:opacity-50"
                    >
                      <option value="1K">1K قياسي</option>
                      <option value="2K">2K عالي الدقة</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-2 p-2.5 rounded-lg bg-[#171A21] border border-white/10">
                  <label className="flex items-center gap-2 text-neutral-300 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={useRefForAiImage}
                      onChange={(e) => setUseRefForAiImage(e.target.checked)}
                      className="accent-[#F5B800]"
                    />
                    <span>استخدام صورة حقيقية من المشروع كمرجع للتعديل عليها</span>
                  </label>
                  {useRefForAiImage && (
                    <select
                      value={posterPhotoUrl}
                      onChange={(e) => setPosterPhotoUrl(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-white"
                    >
                      {PROJECT_MEDIA_ASSETS.map((a) => (
                        <option key={a.url} value={a.url}>
                          {a.label}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <button
                  type="button"
                  onClick={handleGenerateAiImage}
                  disabled={generatingAiImage}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#F5B800] text-[#0E1014] text-xs font-bold hover:bg-[#ffd033] disabled:opacity-60 cursor-pointer"
                >
                  {generatingAiImage ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Wand2 className="w-4 h-4" />
                  )}
                  <span>{generatingAiImage ? 'جاري إنشاء الصورة بالذكاء الاصطناعي...' : 'توليد صورة إعلانية بـ Gemini AI'}</span>
                </button>
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="text-neutral-400">صورة الخلفية من المشروع</label>
                    <select
                      value={posterPhotoUrl}
                      onChange={(e) => setPosterPhotoUrl(e.target.value)}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#171A21] border border-white/15 text-white"
                    >
                      {PROJECT_MEDIA_ASSETS.map((a) => (
                        <option key={a.url} value={a.url}>
                          {a.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-neutral-400">العنوان على البوستر</label>
                    <input
                      type="text"
                      value={pack.posterHeadline}
                      onChange={(e) => setPack({ ...pack, posterHeadline: e.target.value })}
                      className="w-full px-2.5 py-2 rounded-lg bg-[#171A21] border border-white/15 text-white"
                    />
                  </div>
                </div>
                <button
                  type="button"
                  onClick={renderPosterImage}
                  disabled={renderingPoster}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#F5B800] text-[#0E1014] text-xs font-bold cursor-pointer"
                >
                  {renderingPoster ? 'جاري التصميم...' : 'توليد بوستر نصي جاهز (PNG)'}
                </button>
              </div>
            )}

            <canvas ref={posterCanvasRef} className="hidden" />
            {posterDataUrl && (
              <div className="space-y-2 pt-2 border-t border-white/10">
                <img
                  src={posterDataUrl}
                  alt="Generated Poster"
                  className="w-full max-h-72 object-contain rounded-lg border border-white/10"
                />
                <a
                  href={posterDataUrl}
                  download="fabrika-blast-creative.png"
                  className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-lg bg-emerald-500 text-[#0E1014] text-xs font-bold"
                >
                  <Download className="w-4 h-4" />
                  <span>تحميل الصورة الإعلانية (PNG)</span>
                </a>
              </div>
            )}
          </div>

          {/* AI Video & Short Reel Studio */}
          <div className="p-4 rounded-xl bg-[#0E1014] border border-white/10 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-sm font-bold text-white">
                <Film className="w-4 h-4 text-[#F5B800]" />
                <span>استوديو إنتاج الفيديو القصير (Reels / TikTok)</span>
              </div>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-[#171A21] border border-white/10 text-[11px]">
                <button
                  type="button"
                  onClick={() => setVideoMode('ai')}
                  className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                    videoMode === 'ai' ? 'bg-[#F5B800] text-[#0E1014]' : 'text-neutral-400'
                  }`}
                >
                  فيديو AI (Omni MP4)
                </button>
                <button
                  type="button"
                  onClick={() => setVideoMode('canvas')}
                  className={`px-2.5 py-1 rounded font-bold cursor-pointer ${
                    videoMode === 'canvas' ? 'bg-[#F5B800] text-[#0E1014]' : 'text-neutral-400'
                  }`}
                >
                  مونتاج صور WebM
                </button>
              </div>
            </div>

            {videoMode === 'ai' ? (
              <div className="space-y-3 text-xs">
                <div className="space-y-1">
                  <label className="text-neutral-400">سيناريو وحركة الفيديو بالذكاء الاصطناعي</label>
                  <textarea
                    rows={2}
                    value={aiVideoPrompt}
                    onChange={(e) => setAiVideoPrompt(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#171A21] border border-white/15 text-white leading-relaxed"
                  />
                </div>

                <div className="grid grid-cols-3 gap-2">
                  <div className="space-y-1">
                    <label className="text-neutral-400">الأبعاد</label>
                    <select
                      value={aiVideoRatio}
                      onChange={(e) => setAiVideoRatio(e.target.value as '9:16' | '16:9')}
                      className="w-full px-2 py-2 rounded-lg bg-[#171A21] border border-white/15 text-white font-mono-num"
                    >
                      <option value="9:16">9:16 Reels/TikTok</option>
                      <option value="16:9">16:9 Wide</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-neutral-400">المدة</label>
                    <select
                      value={aiVideoDuration}
                      onChange={(e) => setAiVideoDuration(e.target.value as '5s' | '8s' | '10s')}
                      className="w-full px-2 py-2 rounded-lg bg-[#171A21] border border-white/15 text-white font-mono-num"
                    >
                      <option value="5s">5 ثوانٍ</option>
                      <option value="8s">8 ثوانٍ</option>
                      <option value="10s">10 ثوانٍ</option>
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="text-neutral-400">الدقة</label>
                    <select
                      value={aiVideoResolution}
                      onChange={(e) => setAiVideoResolution(e.target.value as '720p' | '1080p')}
                      className="w-full px-2 py-2 rounded-lg bg-[#171A21] border border-white/15 text-white font-mono-num"
                    >
                      <option value="720p">720p HD</option>
                      <option value="1080p">1080p Full HD</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-neutral-400">صورة البداية للتحريك (اختياري — من صور المشروع)</label>
                  <select
                    value={aiVideoRefUrl}
                    onChange={(e) => setAiVideoRefUrl(e.target.value)}
                    className="w-full px-2.5 py-2 rounded-lg bg-[#171A21] border border-white/15 text-white"
                  >
                    <option value="">بدون صورة مرجعية (توليد من النص فقط)</option>
                    {PROJECT_MEDIA_ASSETS.map((a) => (
                      <option key={a.url} value={a.url}>
                        {a.label}
                      </option>
                    ))}
                  </select>
                </div>

                <button
                  type="button"
                  onClick={handleGenerateAiVideo}
                  disabled={generatingAiVideo}
                  className="w-full inline-flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#F5B800] text-[#0E1014] text-xs font-bold hover:bg-[#ffd033] disabled:opacity-60 cursor-pointer"
                >
                  {generatingAiVideo ? (
                    <Loader2 className="w-4 h-4 animate-spin" />
                  ) : (
                    <Video className="w-4 h-4" />
                  )}
                  <span>
                    {generatingAiVideo
                      ? 'جاري إنتاج الفيديو عبر Omni Flash AI (قد يستغرق 1–3 دقائق)...'
                      : 'توليد فيديو قصير بـ Omni Flash AI'}
                  </span>
                </button>
              </div>
            ) : (
              <div className="space-y-3 text-xs">
                <div className="grid grid-cols-2 gap-2">
                  {videoScenePhotos.map((photo, idx) => (
                    <div key={idx} className="space-y-1">
                      <label className="text-neutral-400">صورة المشهد {idx + 1}</label>
                      <select
                        value={photo}
                        onChange={(e) => {
                          const next = [...videoScenePhotos];
                          next[idx] = e.target.value;
                          setVideoScenePhotos(next);
                        }}
                        className="w-full px-2 py-1.5 rounded bg-[#171A21] border border-white/15 text-white"
                      >
                        {PROJECT_MEDIA_ASSETS.map((a) => (
                          <option key={a.url} value={a.url}>
                            {a.label}
                          </option>
                        ))}
                      </select>
                    </div>
                  ))}
                </div>
                <button
                  type="button"
                  onClick={renderShortReelVideo}
                  disabled={renderingVideo}
                  className="w-full py-2.5 px-4 rounded-lg bg-[#F5B800] text-[#0E1014] text-xs font-bold cursor-pointer"
                >
                  {renderingVideo ? `جاري الرندر ${videoProgress}%...` : 'إنتاج مونتاج فيديو سريع (9:16 WebM)'}
                </button>
              </div>
            )}

            {videoBlobUrl && (
              <div className="space-y-2 pt-2 border-t border-white/10">
                <video
                  src={videoBlobUrl}
                  controls
                  playsInline
                  className="w-full max-h-72 rounded-lg border border-white/10 bg-black"
                />
                <a
                  href={videoBlobUrl}
                  download={`fabrika-blast-reel.${videoFileExt}`}
                  className="w-full inline-flex items-center justify-center gap-2 py-2 rounded-lg bg-emerald-500 text-[#0E1014] text-xs font-bold"
                >
                  <Download className="w-4 h-4" />
                  <span>تحميل الفيديو القصير (Reels / TikTok .{videoFileExt})</span>
                </a>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* 2. Social Auto-Publishing + Marketing Automation Integrations */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 p-6 rounded-xl bg-[#171A21] border border-white/10 space-y-5">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div className="flex items-center gap-2">
              <Share2 className="w-5 h-5 text-[#F5B800]" />
              <div>
                <h3 className="text-base font-bold text-white">النشر التلقائي على السوشيال ميديا</h3>
                <p className="text-xs text-neutral-400">توزيع ونشر المنشورات تلقائياً عبر Meta API أو Webhook</p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs text-neutral-400">عنوان الحملة</label>
              <input
                type="text"
                value={postTitle}
                onChange={(e) => setPostTitle(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white"
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-neutral-400">المنصات المستهدفة للنشر</label>
              <div className="flex flex-wrap gap-2">
                {['Facebook', 'Instagram', 'TikTok', 'YouTube Shorts'].map((ch) => {
                  const active = selectedChannels.includes(ch);
                  return (
                    <button
                      key={ch}
                      type="button"
                      onClick={() => toggleChannel(ch)}
                      className={`px-3 py-1.5 rounded-lg border text-xs font-bold cursor-pointer ${
                        active
                          ? 'bg-[#F5B800]/15 border-[#F5B800] text-[#F5B800]'
                          : 'bg-[#0E1014] border-white/15 text-neutral-400'
                      }`}
                    >
                      {ch}
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="space-y-1">
              <label className="text-xs text-neutral-400">تاريخ الجدولة (اختياري — اتركه فارغاً للنشر الفوري)</label>
              <input
                type="datetime-local"
                dir="ltr"
                value={scheduleAt}
                onChange={(e) => setScheduleAt(e.target.value)}
                className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-xs font-mono-num text-white"
              />
            </div>

            <button
              type="button"
              onClick={handlePublishSocial}
              disabled={publishing}
              className="w-full py-3 px-4 rounded-lg bg-[#F5B800] text-[#0E1014] text-sm font-bold hover:bg-[#ffd033] inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Send className="w-4 h-4" />
              <span>{publishing ? 'جاري الإرسال والنشر...' : 'نشر / جدولة الحملة عبر المنصات المتصلة'}</span>
            </button>

            {publishFeedback && (
              <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
                {publishFeedback}
              </div>
            )}
          </div>

          {/* Integrations Settings */}
          <div className="pt-4 border-t border-white/10 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-[#F5B800]">إعدادات ربط برامج التسويق والنشر التلقائي</span>
              <button
                type="button"
                onClick={handleSaveIntegrations}
                disabled={savingInteg}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded bg-white/10 text-xs text-white cursor-pointer"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savedInteg ? 'تم الحفظ' : 'حفظ الربط'}</span>
              </button>
            </div>

            <div className="space-y-2 text-xs">
              <input
                type="url"
                dir="ltr"
                value={integDraft.automationWebhookUrl}
                onChange={(e) => setIntegDraft({ ...integDraft, automationWebhookUrl: e.target.value })}
                placeholder="https://hook.eu2.make.com/... (Make / n8n / Zapier / Buffer Webhook)"
                className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 font-mono-num text-white text-left"
              />
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  dir="ltr"
                  value={integDraft.metaPageId}
                  onChange={(e) => setIntegDraft({ ...integDraft, metaPageId: e.target.value })}
                  placeholder="Meta Facebook Page ID"
                  className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 font-mono-num text-white text-left"
                />
                <input
                  type="password"
                  dir="ltr"
                  value={integDraft.metaAccessToken}
                  onChange={(e) => setIntegDraft({ ...integDraft, metaAccessToken: e.target.value })}
                  placeholder="Meta Page Access Token"
                  className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 font-mono-num text-white text-left"
                />
              </div>
            </div>
          </div>
        </div>

        {/* 3. WhatsApp Marketing Software & Customer Broadcast */}
        <div className="lg:col-span-6 p-6 rounded-xl bg-[#171A21] border border-white/10 space-y-5">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div className="flex items-center gap-2">
              <MessageCircle className="w-5 h-5 text-[#25D366]" />
              <div>
                <h3 className="text-base font-bold text-white">ربط التسويق وإرسال رسائل الواتساب</h3>
                <p className="text-xs text-neutral-400">
                  إرسال مباشر للعملاء المسجلين ({bookings.length} عميل) أو عبر WhatsApp Cloud API / Webhook
                </p>
              </div>
            </div>
          </div>

          <div className="space-y-3">
            <div className="space-y-1">
              <label className="text-xs text-neutral-400">طريقة ربط الإرسال</label>
              <select
                value={integDraft.whatsappMode}
                onChange={(e) =>
                  setIntegDraft({
                    ...integDraft,
                    whatsappMode: e.target.value as 'wa_me_queue' | 'webhook' | 'cloud_api',
                  })
                }
                className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white"
              >
                <option value="wa_me_queue">إرسال مباشر عبر روابط WhatsApp الفورية (بدون رسوم)</option>
                <option value="webhook">ربط مع برامج التسويق (Make / n8n / Wasender / Zapier Webhook)</option>
                <option value="cloud_api">WhatsApp Business Cloud API الرسمي (Meta Graph)</option>
              </select>
            </div>

            {integDraft.whatsappMode === 'webhook' && (
              <input
                type="url"
                dir="ltr"
                value={integDraft.whatsappWebhookUrl}
                onChange={(e) => setIntegDraft({ ...integDraft, whatsappWebhookUrl: e.target.value })}
                placeholder="https://... WhatsApp Marketing Software Webhook URL"
                className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 font-mono-num text-xs text-white text-left"
              />
            )}

            {integDraft.whatsappMode === 'cloud_api' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  dir="ltr"
                  value={integDraft.whatsappPhoneNumberId}
                  onChange={(e) => setIntegDraft({ ...integDraft, whatsappPhoneNumberId: e.target.value })}
                  placeholder="WhatsApp Phone Number ID"
                  className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 font-mono-num text-xs text-white text-left"
                />
                <input
                  type="password"
                  dir="ltr"
                  value={integDraft.whatsappAccessToken}
                  onChange={(e) => setIntegDraft({ ...integDraft, whatsappAccessToken: e.target.value })}
                  placeholder="Meta Cloud API Bearer Token"
                  className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 font-mono-num text-xs text-white text-left"
                />
              </div>
            )}

            <div className="space-y-1">
              <label className="text-xs text-neutral-400">أرقام إضافية للحملة (اختياري — يُضاف تلقائياً أرقام العملاء بالحجوزات)</label>
              <textarea
                rows={2}
                dir="ltr"
                value={waCustomNumbers}
                onChange={(e) => setWaCustomNumbers(e.target.value)}
                placeholder="01025039382, 010XXXXXXXX"
                className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 font-mono-num text-xs text-white text-left"
              />
            </div>

            <div className="space-y-1">
              <label className="text-xs text-neutral-400">نص الرسالة الترويجية</label>
              <textarea
                rows={3}
                value={pack.whatsappBroadcast}
                onChange={(e) => setPack({ ...pack, whatsappBroadcast: e.target.value })}
                className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white"
              />
            </div>

            <button
              type="button"
              onClick={handleWhatsappCampaign}
              disabled={waSending}
              className="w-full py-3 px-4 rounded-lg bg-[#25D366] text-[#0E1014] text-sm font-bold hover:brightness-105 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Users className="w-4 h-4" />
              <span>{waSending ? 'جاري التجهيز والإرسال...' : 'تجهيز وإرسال حملة الواتساب للعملاء'}</span>
            </button>

            {waLinksResult.length > 0 && (
              <div className="max-h-48 overflow-y-auto space-y-2 pt-2 border-t border-white/10">
                {waLinksResult.map((r) => (
                  <div
                    key={r.phone}
                    className="flex items-center justify-between gap-2 p-2.5 rounded-lg bg-[#0E1014] border border-white/10 text-xs"
                  >
                    <div>
                      <span className="font-mono-num text-white">{r.phone}</span>
                      <span className="text-emerald-400 mx-2">· {r.status}</span>
                    </div>
                    <a
                      href={r.waLink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="px-3 py-1 rounded bg-[#25D366]/20 text-[#25D366] font-bold"
                    >
                      فتح وإرسال
                    </a>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Published/Scheduled Social Log */}
      {socialPosts.length > 0 && (
        <div className="p-6 rounded-xl bg-[#171A21] border border-white/10 space-y-4">
          <h3 className="text-base font-bold text-white">سجل منشورات وحملات النشر الذاتي</h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {socialPosts.map((post) => (
              <div key={post.id} className="p-4 rounded-lg bg-[#0E1014] border border-white/10 space-y-1.5">
                <div className="flex items-center justify-between gap-2 text-xs">
                  <span className="font-bold text-[#F5B800] truncate">{post.title}</span>
                  <span className="text-emerald-400 font-mono-num">{post.status}</span>
                </div>
                <div className="text-[11px] font-mono-num text-neutral-400">{post.channels.join(' · ')}</div>
                <p className="text-xs text-neutral-300 line-clamp-2">{post.caption}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
