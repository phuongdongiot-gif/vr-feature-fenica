import { useEffect, useState, type FormEvent } from 'react'
import { CheckCircle2 } from 'lucide-react'
import { SpringModal } from '@vr/ui-kit'
import { useAppStore } from '@vr/state'

export default function LeadModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const preselectedType = useAppStore((s) => s.preselectedLeadUnitType)
  const [unitType, setUnitType] = useState('1pn+')
  const [submitted, setSubmitted] = useState(false)

  useEffect(() => {
    if (preselectedType) setUnitType(preselectedType)
  }, [preselectedType])

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault()
    setSubmitted(true)
    setTimeout(() => {
      setSubmitted(false)
      onClose()
    }, 1800)
  }

  return (
    <SpringModal
      open={open}
      onClose={onClose}
      title="Đăng ký nhận tư vấn"
      subtitle="Nhận bảng giá & chính sách ưu đãi mới nhất từ chủ đầu tư"
      maxWidth="max-w-md"
    >
      {submitted ? (
        <div className="flex flex-col items-center gap-3 py-10 text-center">
          <CheckCircle2 className="h-12 w-12 text-emerald-400" />
          <h3 className="text-lg font-bold text-white">Đăng ký thành công!</h3>
          <p className="text-xs text-slate-300">Chuyên viên tư vấn Fenica sẽ liên hệ với bạn trong thời gian sớm nhất.</p>
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="mb-1 block text-xs font-bold tracking-wider text-gold-300 uppercase">Họ và tên</label>
            <input
              type="text"
              required
              placeholder="Nguyễn Văn A"
              className="w-full rounded-xl border border-white/15 bg-navy-950/70 px-4 py-3 text-base text-white placeholder:text-slate-500 focus:border-gold-400 focus:outline-none sm:text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold tracking-wider text-gold-300 uppercase">Số điện thoại</label>
            <input
              type="tel"
              required
              placeholder="0901 234 567"
              className="w-full rounded-xl border border-white/15 bg-navy-950/70 px-4 py-3 text-base text-white placeholder:text-slate-500 focus:border-gold-400 focus:outline-none sm:text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold tracking-wider text-gold-300 uppercase">Email</label>
            <input
              type="email"
              placeholder="email@example.com"
              className="w-full rounded-xl border border-white/15 bg-navy-950/70 px-4 py-3 text-base text-white placeholder:text-slate-500 focus:border-gold-400 focus:outline-none sm:text-sm"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-bold tracking-wider text-gold-300 uppercase">Loại căn quan tâm</label>
            <select
              value={unitType}
              onChange={(e) => setUnitType(e.target.value)}
              className="w-full rounded-xl border border-white/15 bg-navy-950/90 px-4 py-3 text-base text-white focus:border-gold-400 focus:outline-none sm:text-sm"
            >
              <option value="1pn">1 Phòng ngủ (43.08 m²)</option>
              <option value="1pn+">1 Phòng ngủ + 1 (49.46 – 50.48 m²)</option>
              <option value="2pn">2 Phòng ngủ (66.31 m²)</option>
              <option value="3pn">3 Phòng ngủ (99.01 m²)</option>
            </select>
          </div>
          <button
            type="submit"
            className="btn-shimmer mt-2 w-full cursor-pointer rounded-xl bg-gradient-to-r from-gold-500 to-gold-600 py-3 text-sm font-bold tracking-wider text-navy-950 uppercase shadow-lg shadow-gold-500/25 transition hover:brightness-110 active:scale-[0.98]"
          >
            Gửi yêu cầu tư vấn
          </button>
        </form>
      )}
    </SpringModal>
  )
}
