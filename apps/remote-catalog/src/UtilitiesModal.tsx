import { useState } from 'react'
import { SpringModal, PanZoomImage, TabPills } from '@vr/ui-kit'
import { UTILITIES_FLOOR_1, UTILITIES_FLOOR_2 } from '@vr/data-fenica'

export default function UtilitiesModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [tab, setTab] = useState<'1' | '2'>('1')
  const list = tab === '1' ? UTILITIES_FLOOR_1 : UTILITIES_FLOOR_2
  const offset = tab === '1' ? 1 : 16
  const image = tab === '1' ? '/images/ultis/mau-mat-bang-tien-ich-1.webp' : '/images/ultis/mau-mat-bang-tien-ich-2.webp'

  return (
    <SpringModal
      open={open}
      onClose={onClose}
      title="Mặt bằng tiện ích nội khu"
      subtitle="27 tiện ích chuẩn resort tại tầng trệt và tầng 2"
      maxWidth="max-w-7xl 2xl:max-w-[88vw]"
    >
      <div className="flex flex-col gap-4">
        <TabPills
          options={[
            { id: '1', label: 'Tiện ích Tầng 1', count: UTILITIES_FLOOR_1.length },
            { id: '2', label: 'Tiện ích Tầng 2', count: UTILITIES_FLOOR_2.length },
          ]}
          value={tab}
          onChange={setTab}
        />

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[1fr_340px] 2xl:grid-cols-[1fr_24rem]">
          <div className="h-[42dvh] min-h-[240px] overflow-hidden rounded-2xl border border-white/10 sm:h-[52dvh] lg:h-[60dvh] 2xl:h-[66dvh]">
            <PanZoomImage
              src={image}
              alt={`Mặt bằng tiện ích tầng ${tab}`}
              imgClassName="max-h-[40dvh] sm:max-h-[50dvh] lg:max-h-[58dvh] 2xl:max-h-[64dvh]"
            />
          </div>
          <div className="custom-scrollbar rounded-2xl border border-white/10 bg-[#060d16]/70 p-4 lg:max-h-[60dvh] lg:overflow-y-auto 2xl:max-h-[66dvh]">
            <h3 className="mb-3 text-sm font-bold tracking-wider text-gold-300 uppercase">Danh mục tiện ích</h3>
            <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-1">
              {list.map((name, i) => (
                <li
                  key={name + i}
                  className="flex items-center gap-3 rounded-xl border border-white/5 bg-navy-900/50 px-3 py-2 text-xs font-medium text-slate-100 transition hover:border-gold-400/40"
                >
                  <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-gold-500/20 font-mono text-[10px] font-bold text-gold-300">
                    {String(offset + i).padStart(2, '0')}
                  </span>
                  <span>{name}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </SpringModal>
  )
}
