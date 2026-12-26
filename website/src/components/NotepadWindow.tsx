'use client'

import { motion } from 'motion/react'
import { AlignLeft, ChevronDown, ChevronLeft, ChevronRight, Bell, Bold, Italic, Link2, List, Minus, Plus, Settings, Square, Strikethrough, Table2, WandSparkles, X, CaseSensitive } from 'lucide-react'

const ink = 'text-[#e6e6e6]'
const dim = 'text-[#a8a8a8]'

/** Windows 11 Notepad (dark), drawn for the hero desktop. `text` is what has been typed so far. */
/** Drawn at 640x360, then scaled by `k` so the text stays readable once the whole desktop is shrunk onto a laptop screen. */
const DESIGN = { w: 640, h: 360 }

/** `origin` is the taskbar icon (desktop px): the window grows out of it and shrinks back into it. */
export function NotepadWindow({ show, text = '', caret = false, origin, k = 1.3, fs = 16 }: { show: boolean; text?: string; caret?: boolean; origin: { x: number; y: number }; k?: number; fs?: number }) {
  const BOX = { left: (1280 - DESIGN.w * k) / 2, top: k > 1.4 ? 60 : 100, w: DESIGN.w * k, h: DESIGN.h * k }
  return (
    <motion.div
      aria-hidden
      className="absolute overflow-hidden rounded-[10px] border border-white/10 bg-[#1c1c1c]"
      style={{ left: BOX.left, top: BOX.top, width: BOX.w, height: BOX.h, transformOrigin: `${origin.x - BOX.left}px ${origin.y - BOX.top}px`, fontFamily: "'Segoe UI Variable', 'Segoe UI', system-ui, sans-serif" }}
      initial={false}
      animate={show ? { opacity: 1, scaleX: 1, scaleY: 1 } : { opacity: 0, scaleX: 0.16, scaleY: 0.05 }}
      transition={{ type: 'spring', stiffness: 230, damping: 24, opacity: { duration: 0.18 } }}
    >
      <div style={{ width: DESIGN.w, height: DESIGN.h, zoom: k }}>
      {/* tab strip */}
      <div className="flex h-[36px] items-end bg-[#181818] pl-2.5">
        <span className="mb-[7px] mr-2 grid size-[18px] place-items-center rounded-[5px] bg-[#3a8ee6] text-white"><AlignLeft size={11} /></span>
        <div className={`flex h-[30px] w-[128px] items-center justify-between rounded-t-[7px] bg-[#202020] px-3 text-[11.5px] ${ink}`}>
          Untitled <span className="size-[5px] rounded-full bg-[#e6e6e6]" />
        </div>
        <Plus size={13} className={`mb-[11px] ml-3 ${dim}`} />
        <div className={`ml-auto flex h-full items-center ${dim}`}>
          <span className="grid h-full w-[40px] place-items-center"><Minus size={12} /></span>
          <span className="grid h-full w-[40px] place-items-center"><Square size={9} /></span>
          <span className="grid h-full w-[40px] place-items-center"><X size={13} /></span>
        </div>
      </div>
      {/* menu and formatting row */}
      <div className={`flex h-[36px] items-center gap-3.5 border-b border-white/[0.06] bg-[#202020] px-3 text-[11.5px] ${ink}`}>
        <span className="rounded-md bg-white/[0.07] px-2 py-[3px]">File</span>
        <span>Edit</span>
        <span>View</span>
        <span className="ml-5 flex items-center gap-1">H1 <ChevronDown size={10} className={dim} /></span>
        <span className="flex items-center gap-1"><List size={13} /><ChevronDown size={10} className={dim} /></span>
        <Bold size={13} />
        <Italic size={13} />
        <Strikethrough size={13} />
        <Link2 size={13} />
        <span className="flex items-center gap-1"><Table2 size={13} className={dim} /><ChevronDown size={10} className={dim} /></span>
        <CaseSensitive size={15} />
        <span className={`ml-auto flex items-center gap-3.5 ${dim}`}>
          <WandSparkles size={13} />
          <Bell size={13} />
          <span className="size-[18px] rounded-full bg-[#4a4a4a]" />
          <Settings size={13} />
        </span>
      </div>
      {/* text area */}
      <div className={`h-[calc(100%-36px-36px-24px)] bg-[#1c1c1c] px-4 pt-3 leading-[1.45] ${ink}`} style={{ fontSize: fs }}>
        {text}
        {caret && <span className="ml-[1px] inline-block h-[1.1em] w-[1.5px] translate-y-[3px] animate-pulse bg-[#e6e6e6]" />}
      </div>
      {/* status bar */}
      <div className={`flex h-[24px] items-center gap-5 border-t border-white/[0.06] bg-[#202020] px-3 text-[10.5px] ${dim}`}>
        <span>Ln 1, Col {text.length + 1}</span>
        <span>{text.length} characters</span>
        <span className="ml-auto">100%</span>
        <span>Windows (CRLF)</span>
        <span>UTF-8</span>
      </div>
      </div>
    </motion.div>
  )
}
