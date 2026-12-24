# SITE.md — Turno (Reservas Locales)

## 1. Core Identity
- **Project Name:** Turno — Reservas Locales
- **Stitch Project ID:** `10957978222145363307`
- **Mission:** Plataforma SaaS de agendamiento 24/7 para negocios locales (barberías, salones, spas, clínicas, estudios) con cobro de anticipos (Pix / Stripe), validación de comprobantes por IA, Pase Mágico para clientes y consola Super Admin.
- **Target Audience:** Dueños de negocios locales en Brasil (`pt-BR`) y Latinoamérica/España (`es`), sus equipos de profesionales, y sus clientes finales que reservan desde móvil o web.
- **Voice:** Profesional, directo, confiable, artesanal y libre de exageraciones de marketing IA.

## 2. Visual Language
- **Vibe:** Architectural, Restrained, High-Craft (inspirado en Linear, Cal.com, Stripe y Squire).
- **Primary Polarity:** Obsidian Slate (`#0B0C0E`) con acento Warm Brass (`#C9A25B`) para la plataforma SaaS y paneles; polaridad editorial adaptativa (clara u oscura) para las 8 plantillas web de nicho.

## 3. Architecture & File Structure
- **Stack:** React 19 + Vite 8 + Tailwind CSS v4 + TypeScript (`src/`).
- **Design Tokens:** `src/index.css` + `src/config/niches.ts`.
- **Screens (`src/screens/`):**
  - `LandingShowcaseScreen.tsx` — Landing SaaS principal
  - `AdminPanelScreen.tsx` — Panel de gestión para dueños y profesionales
  - `SystemAdminScreen.tsx` — Consola Super Admin (`/sistema`)
  - `BookingLandingScreen.tsx` — Experiencia pública de reserva + plantillas web (`BusinessLandingPage.tsx`, `NicheBookingHero.tsx`)
  - `MagicPassScreen.tsx` — Pase Mágico digital del cliente
  - `CreateBusinessScreen.tsx` — Wizard de alta de negocio (4 pasos)

## 4. Live Sitemap
- [x] `landing-saas` — Landing SaaS principal (`LandingShowcaseScreen` · Stitch `node_2593213333573420756`)
- [x] `admin-panel` — Panel de Dueño: Agenda, Finanzas, Clientes, Equipo (`AdminPanelScreen` · Stitch `node_8663222739179493986`)
- [x] `super-admin` — Consola Super Admin `/sistema` (`SystemAdminScreen` · Stitch `node_13222053361084229069`)
- [x] `booking-templates` — Plantillas Web de Nicho y Flujo de Reserva (`BookingLandingScreen` / `BusinessLandingPage` · Stitch `node_1598456348586232387`)
- [ ] `magic-pass-onboarding` — Pase Mágico del Cliente y Wizard de Creación (`MagicPassScreen` / `CreateBusinessScreen`)

## 5. The Roadmap (Backlog)
### High Priority
1. Eliminar todos los clichés visuales de IA en `src/index.css` y `LandingShowcaseScreen.tsx` (`BorderBeam`, `AnimatedGradientText`, `SpotlightCard`, glows neón, radial blurs excesivos).
2. Unificar tokens tipográficos, bordes hairline (`1px`), superficies sólidas y números tabulares en `src/index.css`.
3. Rediseñar `LandingShowcaseScreen` con estructura editorial asimétrica y componentes de demostración limpios.
4. Rediseñar `AdminPanelScreen` y sus pestañas (`AdminCalendarView`, `AdminFinanceTab`, `AdminClientsTab`, `AdminTeamTab`, `AdminSettingsTab`) como workspace operativo profesional.
5. Rediseñar `SystemAdminScreen` (`/sistema`) y sus módulos (`ProspectsKanbanBoard`, `PlatformBillingConsole`, `SystemCommandPalette`).

### Medium Priority
6. Elevar las 8 plantillas web de nicho (`BusinessLandingPage`, `NicheBookingHero`, `LandingTemplatesShowcase`, `src/config/niches.ts`) para que cada rubro parezca una marca boutique real diseñada a medida.
7. Pulir `BookingLandingScreen`, `MagicPassScreen` y `CreateBusinessScreen` con estética táctil de alta precisión.

### Low Priority
8. Verificación completa con `npm run lint` y `npm run build` + revisión visual.
