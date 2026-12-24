# Design System: Turno — Plataforma SaaS de Agendamiento & Plantillas Web

## 1. Visual Theme & Atmosphere
Architectural precision meets quiet hospitality. Designed with the restraint of Linear, Cal.com, Stripe, and Squire: crisp solid surfaces, 1px hairline borders, disciplined spacing, and typographic hierarchy instead of decorative AI effects.
- **Density:** Daily App Balanced (5/10) for Landing and Booking; Cockpit Clean (7/10) for Owner Admin and Super Admin panels.
- **Variance:** Offset Asymmetric (6/10) for Landing & Niche Web Templates; Structured Grid (3/10) for Operational Dashboards.
- **Motion:** Restrained Spring Physics (4/10) — tactile, purposeful transitions only. Zero gimmicks.

## 2. Color Palette & Roles (Core SaaS Platform)
- **Obsidian Slate** (`#0B0C0E`) — Primary canvas background (never pure `#000000`)
- **Elevated Charcoal** (`#121418`) — Primary card, panel, and sidebar surface (solid, no muddy glassmorphism)
- **Subtle Panel** (`#181B21`) — Secondary surface, table headers, hover states, input fills
- **Hairline Border** (`rgba(255, 255, 255, 0.08)`) — 1px structural dividers; hover/active `rgba(255, 255, 255, 0.16)`
- **Alabaster Ink** (`#F4F4F5`) — Primary headings and body text
- **Muted Zinc** (`#8E94A0`) — Secondary text, labels, metadata, timestamps
- **Warm Brass** (`#C9A25B`) — Single brand accent for primary CTAs, active nav indicators, focus rings (hover `#D6B26E`, ink on accent `#0B0C0E`)
- **Semantic Status (restrained):** Sage (`#2FB380`) confirmed/paid, Amber (`#D99B38`) pending/hold, Crimson (`#DC5A5A`) cancelled/alert

## 3. Typography Rules
- **Display (SaaS & Dashboards):** `Outfit` — Tight tracking (`-0.025em`), weights 500–600, controlled scale via `clamp()`. No serif in dashboards.
- **Body:** `Plus Jakarta Sans` — Weights 400–600, relaxed leading (`1.55`), max `65ch` for prose.
- **Monospace / Tabular:** `JetBrains Mono` with `font-variant-numeric: tabular-nums` for all currency amounts, Pix/Stripe totals, appointment times, durations, countdowns, and KPI numbers.
- **Banned:** `Inter`, generic system serif fonts (`Times New Roman`, `Georgia`), animated gradient text, uppercase tracking abuse.

## 4. Component Stylings
- **Buttons:** Flat solid fill (`#C9A25B` with `#0B0C0E` ink for primary; `#181B21` with 1px hairline border for secondary; ghost for tertiary). Subtle active press (`translateY(1px)`). Zero neon outer glows, zero pulsing rings.
- **Cards & Panels:** Solid `#121418` background with `1px solid rgba(255, 255, 255, 0.08)` border and `12px` (`0.75rem`) radius for dashboards (`16px` for marketing containers). No blurred glassmorphism blobs, no cursor-tracking spotlight glows, no animated `BorderBeam`.
- **Inputs & Forms:** Label positioned above input (`12px` medium `#8E94A0`), solid `#0F1115` fill, `1px solid rgba(255,255,255,0.10)` border, crisp `#C9A25B` focus ring. Minimum `44px` height for touch targets.
- **Tables & Lists:** Clean horizontal hairline dividers (`1px solid rgba(255,255,255,0.06)`), tabular numbers aligned right, understated status pills with 6px indicator dot.
- **Loaders & Empty States:** Skeleton blocks matching exact content dimensions; composed empty states with clear next action.

## 5. Layout Principles
- **Landing SaaS:** Asymmetric split hero (left editorial value proposition + single primary CTA; right real interactive booking preview framed like a physical product). No centered generic hero, no 3-equal-card AI bento filler. Max-width `1280px`.
- **Owner Admin Panel:** Fixed desktop left sidebar (`240px`) + top operational bar + clean content workspace (`max-w-[1400px]`); collapses to sleek bottom tab bar on mobile (`< 768px`).
- **Super Admin Console (`/sistema`):** Structured operations layout with persistent sidebar, command palette (`Cmd+K`), crisp KPI strip, and clean Kanban/Table views.
- **Public Booking & 8 Niche Web Templates:** Editorial studio photography, distinct typography/radius/polarity per niche (Dark Heritage Barbería, Light Porcelain Nails, Silk Ivory Lashes, Parisian Salon, Botanical Spa, Swiss Clinical Health, Kinetic Asphalt Fitness, Monochrome Gallery Tattoo) with zero clutter and effortless 3-step booking flow.
- **Magic Pass:** Minimalist digital pass resembling an Apple Wallet / architectural boarding pass with crisp QR code, tabular time/date, and clear status bar.

## 6. Motion & Interaction
- **Physics:** Spring `stiffness: 220, damping: 28` or cubic-bezier `[0.16, 1, 0.3, 1]` (`220ms–320ms`).
- **GPU-only:** Animate exclusively `transform` and `opacity`. Respect `prefers-reduced-motion`.
- **Zero Gimmicks:** No floating decorative orbs, no continuous rotating neon dots, no `BorderBeam`, no cursor-following spotlights.

## 7. Anti-Patterns (STRICTLY BANNED — Zero AI Slop)
- NO emojis anywhere in the UI
- NO `Inter` font
- NO pure black (`#000000`)
- NO neon glows, outer box-shadow glows, or purple/cyan AI gradients
- NO `BorderBeam`, `AnimatedGradientText`, or cursor spotlight cards
- NO heavy radial background blobs or muddy `backdrop-filter: blur()` everywhere
- NO 3-equal-column generic feature card grids
- NO fabricated vanity metrics ("99.99% Uptime", "10x Faster")
- NO AI copywriting clichés ("Elevate", "Seamless", "Unleash", "Next-Gen", "Revoluciona")
- NO scroll-down bouncing arrows or filler text
