import { useEffect, useState } from 'react';
import { CheckSquare, Save, Square } from 'lucide-react';
import { usePlatform } from '../../context/PlatformContext';
import { AdminSettings } from '../../types/platform';

export function AdminOverviewTab() {
  const { bookings, adminSettings, saveAdminSettings, services } = usePlatform();
  const [draft, setDraft] = useState<AdminSettings>(adminSettings);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  useEffect(() => {
    setDraft(adminSettings);
  }, [adminSettings]);

  const totalBookings = bookings.length;
  const waitlistCount = bookings.filter((b) => b.status === 'waitlist').length;
  const confirmedOrDone = bookings.filter((b) =>
    ['confirmed', 'in_progress', 'completed'].includes(b.status)
  ).length;
  const paidDeposits = bookings
    .filter((b) => b.paymentStatus === 'deposit_paid' || b.paymentStatus === 'paid_full')
    .reduce((acc, b) => acc + (b.depositAmountEgp || 0), 0);

  const avgSellingPrice =
    services.length > 0
      ? Math.round(
          services
            .filter((s) => s.priceMin > 0)
            .reduce((acc, s) => acc + (s.priceMin + s.priceMax) / 2, 0) /
            Math.max(1, services.filter((s) => s.priceMin > 0).length)
        )
      : 10500;

  const netPerCar = Math.max(0, avgSellingPrice - (draft.directCostPerCarEgp || 4500));
  const monthlyNetProfit = netPerCar * (draft.targetMonthlyCars || 10);
  const avgCapital = Math.round(((draft.capitalMinEgp || 240000) + (draft.capitalMaxEgp || 330000)) / 2);
  const paybackMonths = monthlyNetProfit > 0 ? (avgCapital / monthlyNetProfit).toFixed(1) : '—';

  const toggleStep = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      launchChecklist: prev.launchChecklist.map((step) =>
        step.id === id ? { ...step, completed: !step.completed } : step
      ),
    }));
  };

  const handleSave = async () => {
    setSaving(true);
    try {
      await saveAdminSettings(draft);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2500);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-8">
      {/* KPIs */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <div className="p-5 rounded-xl bg-[#171A21] border border-white/10 space-y-1">
          <div className="text-xs text-neutral-400">إجمالي الحجوزات المسجلة</div>
          <div className="font-mono-num text-2xl font-bold text-white">{totalBookings}</div>
          <div className="text-xs text-neutral-500">في قاعدة البيانات</div>
        </div>
        <div className="p-5 rounded-xl bg-[#171A21] border border-white/10 space-y-1">
          <div className="text-xs text-neutral-400">طلبات قائمة الانتظار (VIP)</div>
          <div className="font-mono-num text-2xl font-bold text-[#F5B800]">{waitlistCount}</div>
          <div className="text-xs text-neutral-500">تحتاج مراجعة وتأكيد موعد</div>
        </div>
        <div className="p-5 rounded-xl bg-[#171A21] border border-white/10 space-y-1">
          <div className="text-xs text-neutral-400">حجوزات مؤكدة / منتهية</div>
          <div className="font-mono-num text-2xl font-bold text-emerald-400">{confirmedOrDone}</div>
          <div className="text-xs text-neutral-500">معدل تشغيل المقطورة</div>
        </div>
        <div className="p-5 rounded-xl bg-[#171A21] border border-white/10 space-y-1">
          <div className="text-xs text-neutral-400">العربون المحصّل إلكترونياً</div>
          <div className="font-mono-num text-2xl font-bold text-white">
            {paidDeposits.toLocaleString('en-US')} <span className="text-xs text-neutral-400">ج.م</span>
          </div>
          <div className="text-xs text-neutral-500">مؤكد في السجل المالي</div>
        </div>
      </div>

      {/* Unit Economics & Financial Simulator */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-6 p-6 rounded-xl bg-[#171A21] border border-white/10 space-y-5">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div>
              <h2 className="text-base font-bold text-white">حاسبة التشغيل واسترداد رأس المال</h2>
              <p className="text-xs text-neutral-400">وفق أرقام الدراسة المالية والتشغيلية للمشروع</p>
            </div>
            <button
              type="button"
              onClick={handleSave}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#F5B800] text-[#0E1014] text-xs font-bold hover:bg-[#ffd033] disabled:opacity-60 cursor-pointer"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'جاري الحفظ...' : savedNotice ? 'تم الحفظ' : 'حفظ الإعدادات'}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1">
              <label className="text-xs text-neutral-400">متوسط التكلفة المباشرة للسيارة (ج.م)</label>
              <input
                type="number"
                value={draft.directCostPerCarEgp}
                onChange={(e) => setDraft({ ...draft, directCostPerCarEgp: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 font-mono-num text-sm text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-neutral-400">المستهدف الشهري (عدد السيارات)</label>
              <input
                type="number"
                value={draft.targetMonthlyCars}
                onChange={(e) => setDraft({ ...draft, targetMonthlyCars: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 font-mono-num text-sm text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-neutral-400">رأس مال المعدات الأدنى (ج.م)</label>
              <input
                type="number"
                value={draft.capitalMinEgp}
                onChange={(e) => setDraft({ ...draft, capitalMinEgp: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 font-mono-num text-sm text-white"
              />
            </div>
            <div className="space-y-1">
              <label className="text-xs text-neutral-400">رأس مال المعدات الأقصى (ج.م)</label>
              <input
                type="number"
                value={draft.capitalMaxEgp}
                onChange={(e) => setDraft({ ...draft, capitalMaxEgp: Number(e.target.value) })}
                className="w-full px-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 font-mono-num text-sm text-white"
              />
            </div>
          </div>

          <div className="grid grid-cols-3 gap-3 pt-3 border-t border-white/10">
            <div>
              <div className="text-[11px] text-neutral-400">متوسط هامش السيارة</div>
              <div className="font-mono-num text-lg font-bold text-[#F5B800]">
                {netPerCar.toLocaleString('en-US')} ج.م
              </div>
            </div>
            <div>
              <div className="text-[11px] text-neutral-400">صافي الربح الشهري المتوقع</div>
              <div className="font-mono-num text-lg font-bold text-emerald-400">
                {monthlyNetProfit.toLocaleString('en-US')} ج.م
              </div>
            </div>
            <div>
              <div className="text-[11px] text-neutral-400">فترة استرداد رأس المال</div>
              <div className="font-mono-num text-lg font-bold text-white">{paybackMonths} شهر</div>
            </div>
          </div>
        </div>

        {/* 30-Day Launch Checklist */}
        <div className="lg:col-span-6 p-6 rounded-xl bg-[#171A21] border border-white/10 space-y-4">
          <div className="flex items-center justify-between border-b border-white/10 pb-3">
            <div>
              <h2 className="text-base font-bold text-white">خطة الانطلاق والتسويق (أول 30 يوماً)</h2>
              <p className="text-xs text-neutral-400">متابعة تنفيذ مراحل الانتشار في القاهرة والجيزة</p>
            </div>
            <span className="font-mono-num text-xs text-[#F5B800] font-semibold">
              {draft.launchChecklist.filter((s) => s.completed).length} / {draft.launchChecklist.length} مكتمل
            </span>
          </div>

          <div className="space-y-3">
            {draft.launchChecklist.map((step) => (
              <button
                key={step.id}
                type="button"
                onClick={() => toggleStep(step.id)}
                className="w-full text-right p-3.5 rounded-lg bg-[#0E1014] border border-white/10 hover:border-[#F5B800]/40 flex items-start gap-3 transition-colors cursor-pointer"
              >
                {step.completed ? (
                  <CheckSquare className="w-5 h-5 text-[#F5B800] shrink-0 mt-0.5" />
                ) : (
                  <Square className="w-5 h-5 text-neutral-500 shrink-0 mt-0.5" />
                )}
                <div className="space-y-1">
                  <div className="flex items-center gap-2 text-xs">
                    <span className="font-semibold text-[#F5B800]">{step.week}</span>
                    <span className="text-neutral-500">·</span>
                    <span className={`font-bold ${step.completed ? 'line-through text-neutral-400' : 'text-white'}`}>
                      {step.title}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-400 leading-relaxed">{step.details}</p>
                </div>
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
