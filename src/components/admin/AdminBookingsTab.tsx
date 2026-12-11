import { useMemo, useState } from 'react';
import { Award, MessageCircle, Search, Trash2 } from 'lucide-react';
import { usePlatform } from '../../context/PlatformContext';
import { BookingRecord, BookingStatus, PaymentStatus } from '../../types/platform';

const STATUS_LABELS: Record<BookingStatus, { label: string; colorClass: string }> = {
  waitlist: { label: 'قائمة الانتظار', colorClass: 'text-[#F5B800]' },
  confirmed: { label: 'موعد مؤكد', colorClass: 'text-sky-400' },
  in_progress: { label: 'قيد التنفيذ', colorClass: 'text-amber-300' },
  completed: { label: 'مكتمل التسليم', colorClass: 'text-emerald-400' },
  cancelled: { label: 'ملغي', colorClass: 'text-red-400' },
};

const PAYMENT_STATUS_LABELS: Record<PaymentStatus, string> = {
  unpaid: 'عند المعاينة',
  pending_verification: 'بانتظار مراجعة التحويل',
  deposit_paid: 'تم سداد العربون',
  paid_full: 'مدفوع بالكامل',
};

export function AdminBookingsTab() {
  const { bookings, updateBooking, removeBooking, isLoadingAdmin } = usePlatform();
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | BookingStatus>('all');
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();
    return bookings.filter((b) => {
      if (statusFilter !== 'all' && b.status !== statusFilter) return false;
      if (!term) return true;
      return (
        b.customerName.toLowerCase().includes(term) ||
        b.phone.includes(term) ||
        b.referenceCode.toLowerCase().includes(term) ||
        b.vehicleModel.toLowerCase().includes(term) ||
        b.area.toLowerCase().includes(term)
      );
    });
  }, [bookings, searchTerm, statusFilter]);

  const handleStatusChange = async (booking: BookingRecord, status: BookingStatus) => {
    setUpdatingId(booking.id);
    try {
      await updateBooking(booking.id, { status });
    } finally {
      setUpdatingId(null);
    }
  };

  const handlePaymentChange = async (booking: BookingRecord, paymentStatus: PaymentStatus) => {
    setUpdatingId(booking.id);
    try {
      await updateBooking(booking.id, { paymentStatus });
    } finally {
      setUpdatingId(null);
    }
  };

  const handleIncrementLoyalty = async (booking: BookingRecord) => {
    const nextCount = ((booking.loyaltyStampCount || 0) + 1) % 6;
    setUpdatingId(booking.id);
    try {
      await updateBooking(booking.id, { loyaltyStampCount: nextCount });
    } finally {
      setUpdatingId(null);
    }
  };

  const buildCustomerWhatsapp = (booking: BookingRecord) => {
    const cleanPhone = booking.phone.replace(/[^0-9]/g, '');
    const intlPhone = cleanPhone.startsWith('0') ? `2${cleanPhone}` : cleanPhone;
    const msg = `مرحباً ${booking.customerName}، بخصوص طلبك رقم ${booking.referenceCode} في فابريكا بلاست لسيارة (${booking.vehicleModel}) — حالة الطلب الآن: ${STATUS_LABELS[booking.status].label}.`;
    return `https://wa.me/${intlPhone}?text=${encodeURIComponent(msg)}`;
  };

  return (
    <div className="space-y-5">
      {/* Toolbar */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4 p-4 rounded-xl bg-[#171A21] border border-white/10">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-neutral-400 absolute right-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="بحث بالاسم، رقم الهاتف، كود الحجز، أو السيارة..."
            className="w-full pr-10 pl-3 py-2 rounded-lg bg-[#0E1014] border border-white/15 text-sm text-white placeholder:text-neutral-500 focus:outline-none focus:border-[#F5B800]"
          />
        </div>

        <div className="flex flex-wrap items-center gap-1 p-1 bg-[#0E1014] rounded-lg border border-white/10">
          {(
            [
              { id: 'all', label: 'الكل' },
              { id: 'waitlist', label: 'قائمة الانتظار' },
              { id: 'confirmed', label: 'مؤكد' },
              { id: 'in_progress', label: 'قيد التنفيذ' },
              { id: 'completed', label: 'مكتمل' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setStatusFilter(tab.id)}
              className={`px-3 py-1.5 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                statusFilter === tab.id ? 'bg-[#F5B800] text-[#0E1014]' : 'text-neutral-300 hover:text-white'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      {/* Table */}
      <div className="rounded-xl border border-white/10 bg-[#171A21] overflow-x-auto">
        {isLoadingAdmin ? (
          <div className="p-8 text-center text-sm text-neutral-400">جاري تحميل سجل الحجوزات...</div>
        ) : filtered.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <div className="text-base font-bold text-white">لا توجد حجوزات مطابقة حالياً</div>
            <p className="text-xs text-neutral-400">
              أي طلب يرسله العميل من نموذج الحجز في واجهة الموقع سيظهر هنا مباشرة مع بيانات الدفع والواتساب.
            </p>
          </div>
        ) : (
          <table className="w-full text-right border-collapse text-xs sm:text-sm">
            <thead>
              <tr className="border-b border-white/10 text-xs text-neutral-400">
                <th className="py-3.5 px-4 font-semibold">المرجع</th>
                <th className="py-3.5 px-4 font-semibold">العميل / المركز</th>
                <th className="py-3.5 px-4 font-semibold">السيارة والمنطقة</th>
                <th className="py-3.5 px-4 font-semibold">الباقة والعربون</th>
                <th className="py-3.5 px-4 font-semibold">حالة الحجز</th>
                <th className="py-3.5 px-4 font-semibold">حالة الدفع</th>
                <th className="py-3.5 px-4 font-semibold">ولاء B2B</th>
                <th className="py-3.5 px-4 font-semibold">إجراء</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {filtered.map((b) => (
                <tr key={b.id} className="hover:bg-white/[0.02]">
                  <td className="py-3 px-4 font-mono-num text-[#F5B800] font-semibold whitespace-nowrap">
                    {b.referenceCode}
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-bold text-white">{b.customerName}</div>
                    <div className="text-xs text-neutral-400 font-mono-num">
                      {b.phone} · {b.clientType}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-white">{b.vehicleModel}</div>
                    <div className="text-xs text-neutral-400">{b.area}</div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="text-white text-xs">{b.serviceTitle}</div>
                    <div className="text-xs font-mono-num text-neutral-400">
                      عربون: {b.depositAmountEgp.toLocaleString('en-US')} ج.م
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <select
                      disabled={updatingId === b.id}
                      value={b.status}
                      onChange={(e) => handleStatusChange(b, e.target.value as BookingStatus)}
                      className={`px-2.5 py-1.5 rounded-md bg-[#0E1014] border border-white/15 text-xs font-semibold ${STATUS_LABELS[b.status].colorClass}`}
                    >
                      {Object.entries(STATUS_LABELS).map(([k, v]) => (
                        <option key={k} value={k} className="text-white">
                          {v.label}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-3 px-4">
                    <select
                      disabled={updatingId === b.id}
                      value={b.paymentStatus}
                      onChange={(e) => handlePaymentChange(b, e.target.value as PaymentStatus)}
                      className="px-2.5 py-1.5 rounded-md bg-[#0E1014] border border-white/15 text-xs text-white"
                    >
                      {Object.entries(PAYMENT_STATUS_LABELS).map(([k, v]) => (
                        <option key={k} value={k}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </td>
                  <td className="py-3 px-4">
                    {b.clientType === 'B2B' ? (
                      <button
                        type="button"
                        onClick={() => handleIncrementLoyalty(b)}
                        title="تسجيل ختم سيارة جديدة في كارت الولاء (4+1)"
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-[#0E1014] border border-white/15 text-xs font-mono-num text-[#F5B800] hover:border-[#F5B800] cursor-pointer"
                      >
                        <Award className="w-3.5 h-3.5" />
                        <span>{b.loyaltyStampCount || 0}/5</span>
                      </button>
                    ) : (
                      <span className="text-xs text-neutral-500">—</span>
                    )}
                  </td>
                  <td className="py-3 px-4">
                    <div className="flex items-center gap-2">
                      <a
                        href={buildCustomerWhatsapp(b)}
                        target="_blank"
                        rel="noopener noreferrer"
                        title="مراسلة العميل عبر واتساب"
                        className="p-2 rounded-md bg-[#25D366]/15 text-[#25D366] hover:bg-[#25D366]/25"
                      >
                        <MessageCircle className="w-4 h-4" />
                      </a>
                      <button
                        type="button"
                        onClick={() => removeBooking(b.id)}
                        title="حذف الحجز"
                        className="p-2 rounded-md bg-red-500/10 text-red-400 hover:bg-red-500/20 cursor-pointer"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
