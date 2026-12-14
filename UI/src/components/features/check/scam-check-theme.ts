"use client"

export type ScamCheckThemeId = "shield-emerald"

export interface ScamCheckThemeConfig {
  id: ScamCheckThemeId
  label: string
  shortLabel: string
  description: string
  swatch: string
  canvasBg: string
  shellBg: string
  chromeFrameBg: string
  canvasFrameBorder: string
  headerBg: string
  leftSidebarBg: string
  brandBadge: string
  navActivePill: string
  guestNavActive: string
  avatarBg: string
  radialTop: string
  dotGrid: string
  spotlightDots: string
  chromeGlow: string
  chromeEdgeGlow: string
  heroPill: string
  heroPillIcon: string
  heroAccent: string
  composerBezel: string
  composerFocus: string
  ctaButton: string
  modeActiveChip: string
  pillHover: string
  pillIcon: string
  tier1Icon: string
  tier2Icon: string
  sidebarBg: string
  sidebarHighlight: string
  surfaceCard: string
  tableHeaderBg: string
  tableRowHover: string
  tableRowSelected: string
  secondaryButton: string
  inputSurface: string
  ctaText: string
  authPanelBg: string
  authPanelAccent: string
}

export const SCAM_CHECK_THEMES: Record<ScamCheckThemeId, ScamCheckThemeConfig> =
  {
    "shield-emerald": {
      id: "shield-emerald",
      label: "Shield Emerald",
      shortLabel: "Khiên Lục Bảo",
      description: "Slate mát · Deep Navy & Emerald",
      swatch: "bg-emerald-600 dark:bg-emerald-400",
      canvasBg: "bg-[#EDF2F4] dark:bg-[#090F19]",
      shellBg: "bg-[#EDF2F4] dark:bg-[#090F19]",
      chromeFrameBg: "bg-[#E2EAEF] dark:bg-[#060B13]",
      canvasFrameBorder:
        "border-slate-900/12 shadow-[0_1px_12px_rgba(15,23,42,0.06)] dark:border-emerald-400/14 dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.04)]",
      headerBg:
        "border-slate-900/12 bg-[#F8FBFC]/88 shadow-[0_1px_12px_rgba(15,23,42,0.05),inset_0_-1px_0_rgba(255,255,255,0.7)] dark:border-emerald-400/15 dark:bg-[#0B1320]/88 dark:shadow-[0_1px_16px_rgba(0,0,0,0.45)]",
      leftSidebarBg:
        "border-slate-900/12 bg-[#F8FBFC]/92 shadow-[1px_0_16px_rgba(15,23,42,0.04),inset_-1px_0_0_rgba(255,255,255,0.7)] dark:border-emerald-400/15 dark:bg-[#0B1320]/94 dark:shadow-[1px_0_20px_rgba(0,0,0,0.45)]",
      brandBadge:
        "border-emerald-500/25 bg-[#0F172A] text-emerald-400 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-300",
      navActivePill:
        "bg-emerald-500/12 ring-1 ring-emerald-600/25 dark:bg-emerald-500/15 dark:ring-emerald-400/25",
      guestNavActive:
        "bg-[#0F172A] text-white shadow-xs dark:bg-emerald-500 dark:text-slate-950",
      avatarBg:
        "bg-[#0F172A] text-white dark:bg-emerald-500 dark:text-slate-950",
      radialTop:
        "bg-[radial-gradient(ellipse_80%_62%_at_50%_0%,rgba(16,185,129,0.26)_0%,rgba(6,182,212,0.10)_42%,transparent_76%)] dark:bg-[radial-gradient(ellipse_80%_64%_at_50%_0%,rgba(16,185,129,0.28)_0%,rgba(6,182,212,0.12)_45%,transparent_76%)]",
      dotGrid:
        "opacity-[0.44] [background-image:radial-gradient(rgba(15,23,42,0.16)_1.1px,transparent_1.1px)] dark:opacity-[0.28] dark:[background-image:radial-gradient(rgba(148,163,184,0.24)_1.1px,transparent_1.1px)]",
      spotlightDots:
        "[background-image:radial-gradient(rgba(5,150,105,0.78)_1.7px,transparent_1.7px)] dark:[background-image:radial-gradient(rgba(52,211,153,0.82)_1.7px,transparent_1.7px)]",
      chromeGlow:
        "bg-[radial-gradient(circle_at_center,rgba(16,185,129,0.18)_0%,rgba(6,182,212,0.06)_45%,transparent_72%)] dark:bg-[radial-gradient(circle_at_center,rgba(52,211,153,0.18)_0%,rgba(6,182,212,0.07)_45%,transparent_72%)]",
      chromeEdgeGlow:
        "bg-[radial-gradient(circle_at_center,rgba(16,185,129,0.58)_0%,transparent_72%)] dark:bg-[radial-gradient(circle_at_center,rgba(52,211,153,0.58)_0%,transparent_72%)]",
      heroPill:
        "border-emerald-600/25 bg-white/90 text-slate-800 dark:border-emerald-400/25 dark:bg-slate-900/85 dark:text-slate-100",
      heroPillIcon: "text-emerald-600 dark:text-emerald-400",
      heroAccent:
        "text-emerald-700 underline decoration-emerald-500/35 decoration-[3px] underline-offset-[6px] dark:text-emerald-400 dark:decoration-emerald-400/40",
      composerBezel:
        "border-slate-900/12 bg-white/70 shadow-[0_14px_38px_-12px_rgba(15,23,42,0.14),0_2px_6px_rgba(15,23,42,0.06)] dark:border-emerald-400/20 dark:bg-slate-900/75 dark:shadow-[0_18px_48px_-12px_rgba(0,0,0,0.65)]",
      composerFocus:
        "focus-within:border-emerald-600/55 focus-within:shadow-[0_18px_44px_-10px_rgba(16,185,129,0.22),0_0_0_3px_rgba(16,185,129,0.14)] dark:focus-within:border-emerald-400/55 dark:focus-within:shadow-[0_18px_52px_-10px_rgba(16,185,129,0.25),0_0_0_3px_rgba(52,211,153,0.18)]",
      ctaButton:
        "bg-[#0F172A] text-white shadow-sm hover:bg-[#1E293B] dark:bg-emerald-500 dark:text-slate-950 dark:hover:bg-emerald-400",
      modeActiveChip:
        "border-emerald-600/30 bg-emerald-500/10 text-emerald-900 hover:bg-emerald-500/15 dark:border-emerald-400/30 dark:bg-emerald-500/15 dark:text-emerald-200",
      pillHover:
        "hover:border-emerald-600/40 hover:bg-white hover:text-slate-950 dark:hover:border-emerald-400/40 dark:hover:bg-slate-900",
      pillIcon: "text-emerald-700 dark:text-emerald-400",
      tier1Icon:
        "border-emerald-600/20 bg-emerald-500/10 text-emerald-700 dark:border-emerald-400/25 dark:bg-emerald-500/15 dark:text-emerald-300",
      tier2Icon:
        "border-slate-900/15 bg-slate-900/8 text-slate-800 dark:border-slate-400/25 dark:bg-slate-500/15 dark:text-slate-200",
      sidebarBg:
        "border-slate-900/10 bg-[#F7FAFB]/90 dark:border-emerald-400/12 dark:bg-[#0D1524]/92",
      sidebarHighlight:
        "border-emerald-600/20 bg-emerald-500/[0.06] dark:border-emerald-400/20 dark:bg-emerald-500/10",
      surfaceCard:
        "border-slate-900/12 bg-[#F8FBFC]/92 shadow-[0_10px_30px_-14px_rgba(15,23,42,0.12),inset_0_1px_0_rgba(255,255,255,0.75)] backdrop-blur-md dark:border-emerald-400/15 dark:bg-[#0B1320]/94 dark:shadow-[0_16px_40px_-14px_rgba(0,0,0,0.58),inset_0_1px_0_rgba(52,211,153,0.08)]",
      tableHeaderBg:
        "border-slate-900/10 bg-emerald-500/[0.06] text-slate-700 dark:border-emerald-400/15 dark:bg-emerald-500/[0.09] dark:text-emerald-100/80",
      tableRowHover:
        "hover:bg-emerald-500/[0.05] dark:hover:bg-emerald-400/[0.06]",
      tableRowSelected:
        "bg-emerald-500/12 ring-1 ring-inset ring-emerald-600/25 dark:bg-emerald-500/15 dark:ring-emerald-400/25",
      secondaryButton:
        "border-slate-900/12 bg-[#F8FBFC]/90 text-slate-800 shadow-2xs hover:border-emerald-600/40 hover:bg-white hover:text-slate-950 dark:border-emerald-400/18 dark:bg-[#0E1829]/90 dark:text-slate-100 dark:hover:border-emerald-400/45 dark:hover:bg-[#122036]",
      inputSurface:
        "border-slate-900/12 bg-white/80 text-slate-900 placeholder:text-slate-500 focus-visible:border-emerald-600/50 dark:border-emerald-400/16 dark:bg-[#08101C]/85 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus-visible:border-emerald-400/50",
      ctaText: "text-white dark:text-slate-950",
      authPanelBg:
        "bg-[#0B1420] text-slate-100 [background-image:radial-gradient(ellipse_90%_70%_at_15%_0%,rgba(16,185,129,0.28),transparent_68%)]",
      authPanelAccent: "text-emerald-400",
    },
  }

const EMERALD_THEME_STATE = {
  themeId: "shield-emerald" as const,
  theme: SCAM_CHECK_THEMES["shield-emerald"],
}

export function useScamCheckTheme() {
  return EMERALD_THEME_STATE
}
