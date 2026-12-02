/**
 * Lumen AI – Obsidian Bio-OS Design System
 * ─────────────────────────────────────────────────────────────
 * Deep Obsidian glass surfaces, specular top edge highlights,
 * emerald/cyan/violet/amber clinical accents, and crisp contrast.
 */

export const THEME = {
  /* ──── Background ──── */
  colors: {
    /** Deep Obsidian canvas gradient stops (top → bottom) */
    bgGradientStart: '#07110d',
    bgGradientMid: '#0b1813',
    bgGradientEnd: '#050b08',
    /** Flat fallback */
    bgSolid: '#050b08',

    /* ──── Ambient Atmospheric Glow (Emerald & Teal Aura) ──── */
    ambientChampagne: '#10b981',
    ambientChampagneGlow: 'rgba(16, 185, 129, 0.22)',
    ambientEmeraldGlow: 'rgba(16, 185, 129, 0.18)',

    /* ──── Obsidian Dark Glass Surfaces ──── */
    /** Primary Obsidian dark-glass card */
    cardBg: 'rgba(9, 20, 16, 0.90)',
    /** Solid Obsidian variant */
    cardBgSolid: '#091410',
    /** Elevated inner card */
    cardBgLight: 'rgba(13, 28, 22, 0.92)',
    /** Subtle specular border */
    cardBorder: 'rgba(255, 255, 255, 0.09)',
    /** Inner-card divider */
    cardDivider: 'rgba(255, 255, 255, 0.07)',

    /* ──── Text on Cards (Crisp, High-Contrast Light Inks) ──── */
    /** Primary heading on Obsidian card */
    cardTextPrimary: '#f8fafc',
    /** Secondary/body on Obsidian card */
    cardTextSecondary: '#94a3b8',
    /** Tertiary/muted on Obsidian card */
    cardTextTertiary: '#64748b',

    /* ──── Text on Dark Background (Ultra-Bright & Crisp) ──── */
    /** Page title / hero text – crisp snow white */
    textOnDarkPrimary: '#f8fafc',
    /** Page subtitle – cool slate */
    textOnDarkSecondary: '#94a3b8',
    /** Muted label on dark */
    textOnDarkTertiary: '#64748b',

    /* ──── Accent: Amber / Warm Highlight ──── */
    accentCaramel: '#f59e0b',
    accentCaramelLight: '#fbbf24',
    accentCaramelBg: 'rgba(245, 158, 11, 0.16)',

    /* ──── Accent: Orange/Amber (Steps, Streaks & Burn) ──── */
    accentOrange: '#f97316',
    accentOrangeLight: '#fb923c',
    accentOrangeBg: 'rgba(249, 115, 22, 0.15)',

    /* ──── Accent: Green/Emerald ──── */
    accentGreen: '#10b981',
    accentGreenLight: '#34d399',
    accentGreenBg: 'rgba(16, 185, 129, 0.15)',

    /* ──── Accent: Primary Action Emerald ──── */
    accentTeal: '#10b981',
    accentTealLight: '#34d399',

    /* ──── Status Colours ──── */
    statusSuccess: '#10b981',
    statusWarning: '#f59e0b',
    statusError: '#ef4444',
    statusInfo: '#38bdf8',

    /* ──── Bottom Navigation (Floating Capsule Island) ──── */
    /** Floating capsule background */
    navIslandBg: '#0b1612',
    navIslandBorder: 'rgba(255, 255, 255, 0.12)',
    /** Active tab pill */
    navActivePill: '#ffffff',
    /** Active tab icon/text */
    navActiveIcon: '#050b08',
    /** Inactive tab icon */
    navInactiveIcon: '#cbd5e1',
    navInactiveText: '#94a3b8',

    /* ──── Slide Drawer ──── */
    drawerBg: '#08130f',
    drawerItemBg: 'rgba(255, 255, 255, 0.045)',
    drawerItemActiveBg: 'rgba(16, 185, 129, 0.14)',
    drawerDivider: 'rgba(255, 255, 255, 0.08)',

    /* ──── Misc ──── */
    overlay: 'rgba(3, 9, 7, 0.84)',
    shimmer: 'rgba(255, 255, 255, 0.08)',
    white: '#ffffff',
    black: '#000000',
    transparent: 'transparent',

    /* ──── Chat Bubbles ──── */
    chatAssistantBg: 'rgba(9, 20, 16, 0.92)',
    chatAssistantText: '#f8fafc',
    chatUserBg: '#0e2d21',
    chatUserText: '#ffffff',
    chatInputBg: 'rgba(255, 255, 255, 0.06)',
    chatInputText: '#f8fafc',
    chatInputPlaceholder: '#64748b',

    /* ──── Toggle / Switch ──── */
    toggleActive: '#10b981',
    toggleInactive: '#1e352d',
    toggleThumb: '#ffffff',

    /* ──── Pill / Segment Controls ──── */
    pillActiveBg: '#10b981',
    pillActiveText: '#050b08',
    pillInactiveBg: 'rgba(255, 255, 255, 0.05)',
    pillInactiveText: '#94a3b8',

    /* ──── Badges / Achievement Tiers ──── */
    tierBronze: '#cd7f32',
    tierSilver: '#c0c0c0',
    tierGold: '#ffd700',
    tierPlatinum: '#e5e4e2',
    tierDiamond: '#b9f2ff',
  },

  /* ──── Border Radii ──── */
  radii: {
    xs: 8,
    sm: 12,
    md: 16,
    lg: 20,
    xl: 24,
    xxl: 28,
    pill: 9999,
  },

  /* ──── Shadows ──── */
  shadows: {
    card: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.14,
      shadowRadius: 12,
      elevation: 5,
    },
    cardLight: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: 2 },
      shadowOpacity: 0.08,
      shadowRadius: 6,
      elevation: 3,
    },
    nav: {
      shadowColor: '#000000',
      shadowOffset: { width: 0, height: -3 },
      shadowOpacity: 0.35,
      shadowRadius: 18,
      elevation: 12,
    },
    glow: {
      shadowColor: '#10b981',
      shadowOffset: { width: 0, height: 0 },
      shadowOpacity: 0.35,
      shadowRadius: 12,
      elevation: 8,
    },
    glowWarm: {
      shadowColor: '#b87a4c',
      shadowOffset: { width: 0, height: 4 },
      shadowOpacity: 0.35,
      shadowRadius: 14,
      elevation: 8,
    },
  },

  /* ──── Spacing (multiples of 4) ──── */
  spacing: {
    xs: 4,
    sm: 8,
    md: 12,
    lg: 16,
    xl: 20,
    xxl: 24,
    xxxl: 32,
  },

  /* ──── Typography ──── */
  fonts: {
    thin: '300' as const,
    regular: '400' as const,
    medium: '500' as const,
    semibold: '600' as const,
    bold: '700' as const,
    heavy: '800' as const,
    black: '900' as const,
  },
} as const;

export type Theme = typeof THEME;
export default THEME;
