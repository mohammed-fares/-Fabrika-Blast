import React, { useState } from 'react';
import {
  CheckCircle2,
  Download,
  Globe,
  KeyRound,
  Layers,
  Lock,
  PackageCheck,
  Paintbrush,
  Puzzle,
  ShieldCheck,
} from 'lucide-react';
import { usePlatform } from '../../context/PlatformContext';
import { getApiUrl } from '../../lib/apiBase';

type ExportFormat = 'theme' | 'plugin' | 'static' | 'complete';

export function AdminWordPressAndSecurityTab() {
  const { authStatus, isFirebaseAdmin, getAuthToken, changeAdminPassword } = usePlatform();

  // Password Change State
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [pwLoading, setPwLoading] = useState(false);
  const [pwError, setPwError] = useState('');
  const [pwSuccess, setPwSuccess] = useState('');

  // Export State
  const [exportingFormat, setExportingFormat] = useState<ExportFormat | null>(null);
  const [exportError, setExportError] = useState('');
  const [downloadedFilename, setDownloadedFilename] = useState('');

  const handlePasswordChange = async (e: React.FormEvent) => {
    e.preventDefault();
    setPwError('');
    setPwSuccess('');

    if (newPassword.length < 6) {
      setPwError('يجب أن لا تقل كلمة السر الجديدة عن 6 أحرف.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError('كلمة السر الجديدة وتأكيدها غير متطابقين.');
      return;
    }

    setPwLoading(true);
    try {
      await changeAdminPassword(currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPwSuccess('تم تحديث كلمة سر لوحة التحكم بنجاح وتفعيل الجلسة الجديدة.');
    } catch (err) {
      setPwError(err instanceof Error ? err.message : 'تعذر تغيير كلمة السر.');
    } finally {
      setPwLoading(false);
    }
  };

  const formatFileNames: Record<ExportFormat, string> = {
    theme: 'fabrika-blast-wordpress-theme.zip',
    plugin: 'fabrika-blast-wordpress-plugin.zip',
    static: 'fabrika-blast-static-web.zip',
    complete: 'fabrika-blast-complete-multiplatform.zip',
  };

  const handleDownloadPackage = async (format: ExportFormat) => {
    setExportingFormat(format);
    setExportError('');
    setDownloadedFilename('');
    try {
      const token = await getAuthToken();
      if (!token) throw new Error('يرجى تسجيل الدخول أولاً.');
      const resp = await fetch(getApiUrl(`/api/export/wordpress-bundle?format=${format}`), {
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!resp.ok) {
        const errData = (await resp.json().catch(() => ({}))) as { error?: string };
        throw new Error(errData.error || 'تعذر تحميل الحزمة المطلوبة.');
      }
      const blob = await resp.blob();
      const filename = formatFileNames[format];
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      setDownloadedFilename(filename);
    } catch (err) {
      setExportError(err instanceof Error ? err.message : 'حدث خطأ أثناء إنشاء ملف ZIP.');
    } finally {
      setExportingFormat(null);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
      {/* Left: Full WordPress & Multi-Platform Exporter */}
      <div className="lg:col-span-7 p-6 rounded-xl bg-[#171A21] border border-white/10 space-y-5">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div className="flex items-start gap-3">
            <PackageCheck className="w-6 h-6 text-[#F5B800] shrink-0 mt-0.5" />
            <div>
              <h2 className="text-lg font-bold text-white">
                تصدير المنصة كاملة للتركيب على ووردبريس (كثيم وإضافة) وجميع المنصات
              </h2>
              <p className="text-xs text-neutral-400 mt-1 leading-relaxed">
                حزمة أصلية كاملة 100% يتم بناؤها لحظياً بأحدث تعديلاتك وصورك وأسعارك، مع واجهة الموقع، لوحة التحكم الكاملة، محاكي الذكاء الاصطناعي، الفحص ثلاثي الأبعاد 3D، بوابات الدفع، والواتساب.
              </p>
            </div>
          </div>
        </div>

        {/* 4 Export Format Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {/* 1. WordPress Theme */}
          <div className="p-4 rounded-xl bg-[#0E1014] border border-[#F5B800]/50 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-sm font-bold text-[#F5B800]">
                  <Paintbrush className="w-4 h-4" />
                  <span>ثيم ووردبريس كامل (Theme)</span>
                </span>
                <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#F5B800]/20 text-[#F5B800]">
                  موصى به
                </span>
              </div>
              <p className="text-xs text-neutral-300 leading-relaxed">
                يرفع مباشرة من: <strong>المظهر ← قوالب ← أضف جديد ← رفع قالب</strong>. يفعّل المنصة كاملة فوراً كصفحة رئيسية أصلية مع REST API وقاعدة بيانات SQL مدمجة.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleDownloadPackage('theme')}
              disabled={exportingFormat !== null}
              className="w-full py-2.5 px-4 rounded-lg bg-[#F5B800] text-[#0E1014] font-bold text-xs hover:bg-[#ffd033] disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer"
            >
              <Download className="w-4 h-4" />
              <span>
                {exportingFormat === 'theme'
                  ? 'جاري بناء وضغط الثيم...'
                  : 'تحميل ثيم ووردبريس (Theme .zip)'}
              </span>
            </button>
          </div>

          {/* 2. WordPress Plugin */}
          <div className="p-4 rounded-xl bg-[#0E1014] border border-white/15 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-sm font-bold text-white">
                <Puzzle className="w-4 h-4 text-[#F5B800]" />
                <span>إضافة ووردبريس (Plugin)</span>
              </div>
              <p className="text-xs text-neutral-300 leading-relaxed">
                يرفع من: <strong>إضافات ← أضف جديد</strong> للتركيب فوق ثيمك الحالي عبر قالب صفحة كاملة أو الكود المختصر{' '}
                <code className="font-mono-num text-[#F5B800]">[fabrika_blast_platform]</code>.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleDownloadPackage('plugin')}
              disabled={exportingFormat !== null}
              className="w-full py-2.5 px-4 rounded-lg bg-white/10 text-white font-bold text-xs hover:bg-[#F5B800] hover:text-[#0E1014] disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>
                {exportingFormat === 'plugin'
                  ? 'جاري تجهيز الإضافة...'
                  : 'تحميل إضافة ووردبريس (Plugin .zip)'}
              </span>
            </button>
          </div>

          {/* 3. Static cPanel / Cloud Platforms */}
          <div className="p-4 rounded-xl bg-[#0E1014] border border-white/15 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-sm font-bold text-white">
                <Globe className="w-4 h-4 text-[#F5B800]" />
                <span>استضافات cPanel والمنصات الأخرى</span>
              </div>
              <p className="text-xs text-neutral-300 leading-relaxed">
                نسخة ويب مستقلة (HTML/JS/CSS + الصور + .htaccess) جاهزة للرفع الفوري على استضافات cPanel أو Vercel أو Netlify أو Cloudflare Pages.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleDownloadPackage('static')}
              disabled={exportingFormat !== null}
              className="w-full py-2.5 px-4 rounded-lg bg-white/10 text-white font-bold text-xs hover:bg-[#F5B800] hover:text-[#0E1014] disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>
                {exportingFormat === 'static'
                  ? 'جاري بناء ملفات الاستضافة...'
                  : 'تحميل نسخة الاستضافات (Static .zip)'}
              </span>
            </button>
          </div>

          {/* 4. Master Multi-Platform Complete Bundle */}
          <div className="p-4 rounded-xl bg-[#0E1014] border border-white/15 flex flex-col justify-between gap-3">
            <div className="space-y-1.5">
              <div className="inline-flex items-center gap-1.5 text-sm font-bold text-white">
                <Layers className="w-4 h-4 text-[#F5B800]" />
                <span>الحزمة الشاملة + الكود المصدري</span>
              </div>
              <p className="text-xs text-neutral-300 leading-relaxed">
                ملف واحد يضم: ملف الثيم الجاهز + ملف الإضافة الجاهز + نسخة الاستضافة المشتركة + الكود المصدري الكامل (Node.js + React) لسيرفرات VPS.
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleDownloadPackage('complete')}
              disabled={exportingFormat !== null}
              className="w-full py-2.5 px-4 rounded-lg bg-white/10 text-white font-bold text-xs hover:bg-[#F5B800] hover:text-[#0E1014] disabled:opacity-60 inline-flex items-center justify-center gap-2 cursor-pointer transition-colors"
            >
              <Download className="w-4 h-4" />
              <span>
                {exportingFormat === 'complete'
                  ? 'جاري تجميع الحزمة الشاملة...'
                  : 'تحميل الحزمة الشاملة الكاملة (.zip)'}
              </span>
            </button>
          </div>
        </div>

        <div className="p-3.5 rounded-lg bg-[#0E1014] border border-white/10 text-xs text-neutral-300 space-y-1.5">
          <div className="font-bold text-[#F5B800]">ماذا تتضمن نسخة ووردبريس تلقائياً؟</div>
          <ul className="list-disc list-inside space-y-1 text-neutral-400">
            <li>تطابق كامل 100% للتصميم الأصلي باللغتين العربية (خط Cairo) والإنجليزية مع كافة صور السفع الرطب.</li>
            <li>جداول قاعدة بيانات MySQL للحجوزات والفحص ثلاثي الأبعاد + تخزين حالة المنصة والأسعار داخل ووردبريس.</li>
            <li>جسر REST API متكامل داخل ووردبريس لتشغيل لوحة التحكم بكلمة السر، Gemini AI، المحاكي التفاعلي، الواتساب، والدفع الإلكتروني.</li>
          </ul>
        </div>

        {exportError && (
          <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
            {exportError}
          </div>
        )}

        {downloadedFilename && (
          <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>
              تم بناء وتحميل <strong dir="ltr">{downloadedFilename}</strong> بنجاح وهي جاهزة الآن للتركيب المباشر.
            </span>
          </div>
        )}
      </div>

      {/* Right: Change Admin Password */}
      <div className="lg:col-span-5 p-6 rounded-xl bg-[#171A21] border border-white/10 space-y-5">
        <div className="flex items-start gap-3 border-b border-white/10 pb-4">
          <KeyRound className="w-6 h-6 text-[#F5B800] shrink-0 mt-0.5" />
          <div>
            <h2 className="text-lg font-bold text-white">تغيير كلمة سر لوحة التحكم</h2>
            <p className="text-xs text-neutral-400 mt-1">
              يتم تشفير كلمة السر بأمان وحفظها محمية على الخادم.
            </p>
          </div>
        </div>

        <div className="p-3.5 rounded-lg bg-[#0E1014] border border-white/10 flex items-center justify-between text-xs">
          <span className="text-neutral-400">حالة حماية كلمة السر:</span>
          <span className="inline-flex items-center gap-1.5 text-emerald-400 font-bold">
            <ShieldCheck className="w-4 h-4" />
            <span>{authStatus.hasPasswordConfigured ? 'مفعّلة ومحمية' : 'بانتظار التعيين'}</span>
          </span>
        </div>

        <form onSubmit={handlePasswordChange} className="space-y-4">
          {authStatus.hasPasswordConfigured && !isFirebaseAdmin && (
            <div className="space-y-1.5">
              <label className="text-xs font-semibold text-neutral-300">كلمة السر الحالية</label>
              <input
                type="password"
                required
                dir="ltr"
                value={currentPassword}
                onChange={(e) => setCurrentPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white text-left"
              />
            </div>
          )}

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-neutral-300">كلمة السر الجديدة (6 أحرف فأكثر)</label>
            <input
              type="password"
              required
              minLength={6}
              dir="ltr"
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white text-left"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-semibold text-neutral-300">تأكيد كلمة السر الجديدة</label>
            <input
              type="password"
              required
              minLength={6}
              dir="ltr"
              value={confirmPassword}
              onChange={(e) => setConfirmPassword(e.target.value)}
              className="w-full px-3.5 py-2.5 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white text-left"
            />
          </div>

          {pwError && (
            <div className="p-3 rounded-lg bg-red-500/10 border border-red-500/30 text-xs text-red-300">
              {pwError}
            </div>
          )}

          {pwSuccess && (
            <div className="p-3 rounded-lg bg-emerald-500/10 border border-emerald-500/30 text-xs text-emerald-300">
              {pwSuccess}
            </div>
          )}

          <button
            type="submit"
            disabled={pwLoading}
            className="w-full py-3 px-5 rounded-lg bg-white/10 hover:bg-[#F5B800] hover:text-[#0E1014] text-white font-bold text-sm transition-colors inline-flex items-center justify-center gap-2 cursor-pointer"
          >
            <Lock className="w-4 h-4" />
            <span>{pwLoading ? 'جاري التحديث...' : 'حفظ كلمة السر الجديدة'}</span>
          </button>
        </form>
      </div>
    </div>
  );
}
