import { BedDouble, Building2, Home, Layers, MapPin, ShieldCheck } from 'lucide-react'
import { SpringModal } from '@vr/ui-kit'
import { PROJECT_INFO } from '@vr/data-fenica'

export default function OverviewModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <SpringModal
      open={open}
      onClose={onClose}
      title="Tổng quan dự án Fenica"
      subtitle={PROJECT_INFO.tagline}
      maxWidth="max-w-6xl 2xl:max-w-[84vw]"
    >
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="flex flex-col gap-4">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5 transition-colors hover:border-gold-400/35 sm:p-5">
            <div className="mb-2 flex items-center gap-2 text-xs font-bold tracking-[0.2em] text-gold-400 uppercase">
              <MapPin className="h-4 w-4" /> Vị trí
            </div>
            <p className="text-base leading-relaxed font-medium text-white">{PROJECT_INFO.location}</p>
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5 transition-colors hover:border-gold-400/35 sm:p-5">
              <div className="mb-2 text-[11px] font-bold tracking-[0.2em] text-gold-400 uppercase">Tổng diện tích</div>
              <div className="text-3xl font-black text-gold-300 sm:text-4xl">5.537</div>
              <div className="text-xs text-slate-300">m²</div>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5 transition-colors hover:border-gold-400/35 sm:p-5">
              <div className="mb-2 text-[11px] font-bold tracking-[0.2em] text-gold-400 uppercase">Chiều cao</div>
              <div className="text-3xl font-black text-gold-300 sm:text-4xl">22</div>
              <div className="text-xs text-slate-300">tầng • 02 tháp</div>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5 transition-colors hover:border-gold-400/35 sm:p-5">
            <div className="mb-2 flex items-center gap-2 text-xs font-bold tracking-[0.2em] text-gold-400 uppercase">
              <Layers className="h-4 w-4" /> Quy mô
            </div>
            <p className="text-base font-medium text-white">{PROJECT_INFO.scale}</p>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5 transition-colors hover:border-gold-400/35 sm:p-5">
              <div className="mb-2 flex items-center gap-2 text-[11px] font-bold tracking-[0.2em] text-gold-400 uppercase">
                <Building2 className="h-3.5 w-3.5" /> Chủ đầu tư
              </div>
              <p className="text-sm font-medium text-white">{PROJECT_INFO.developer}</p>
              <p className="mt-1 text-xs text-slate-400">Phát triển: {PROJECT_INFO.coDeveloper}</p>
            </div>
            <div className="rounded-2xl border border-white/10 bg-white/5 p-3.5 transition-colors hover:border-gold-400/35 sm:p-5">
              <div className="mb-2 flex items-center gap-2 text-[11px] font-bold tracking-[0.2em] text-gold-400 uppercase">
                <ShieldCheck className="h-3.5 w-3.5" /> Pháp lý
              </div>
              <p className="text-base font-bold text-emerald-300">{PROJECT_INFO.legal}</p>
            </div>
          </div>
        </div>

        <div className="flex flex-col rounded-2xl border border-gold-400/25 bg-gradient-to-b from-gold-500/10 to-white/5 p-4 sm:p-6">
          <div className="text-xs font-bold tracking-[0.2em] text-gold-300 uppercase">Tổng số căn hộ</div>
          <div className="mt-2 mb-6 flex items-baseline gap-3">
            <span className="text-5xl font-black tracking-tight text-gold-300 sm:text-6xl">
              {PROJECT_INFO.totalUnits}
            </span>
            <span className="text-lg font-bold tracking-widest text-white uppercase">Căn hộ</span>
          </div>

          <div className="flex flex-1 flex-col gap-3">
            {PROJECT_INFO.unitTypes.map((u, i) => (
              <div
                key={u.name}
                className="flex items-center justify-between gap-2 rounded-2xl border border-white/10 bg-navy-900/60 p-3 transition hover:border-gold-400/50 sm:p-4"
              >
                <div className="flex items-center gap-3">
                  <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-gold-500/15 text-gold-300">
                    {i < 2 ? <Home className="h-5 w-5" /> : <BedDouble className="h-5 w-5" />}
                  </div>
                  <span className="font-semibold text-white">{u.name}</span>
                </div>
                <span className="whitespace-nowrap text-sm font-bold text-gold-300 sm:text-base">{u.area}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </SpringModal>
  )
}
