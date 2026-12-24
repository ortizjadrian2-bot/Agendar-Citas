import { useEffect, useMemo, useState } from 'react';
import { BellRing, CalendarPlus, LayoutGrid, Sparkles } from 'lucide-react';
import { getNicheConfig, NICHE_CONFIGS, NICHE_LIST } from '../config/niches';
import type {
  AppLanguage,
  BusinessConfig,
  BusinessLandingTemplateId,
  BusinessNiche,
} from '../types';
import { BusinessLandingPage } from './BusinessLandingPage';

interface LandingTemplatesShowcaseProps {
  language: AppLanguage;
  selectedNiche: BusinessNiche;
  onSelectNiche: (niche: BusinessNiche) => void;
  onStartTrial: () => void;
}

const RECOMMENDED_TEMPLATE_BY_NICHE: Record<BusinessNiche, BusinessLandingTemplateId> = {
  barberia: 'luxe',
  salon_unas: 'bento',
  estetica_pestanas: 'editorial',
  salon_belleza: 'bento',
  spa_estetica: 'minimal',
  clinica_salud: 'minimal',
  fitness_entrenamiento: 'modern',
  tatuajes_arte: 'luxe',
};

const TEMPLATE_PILLS: Array<{
  id: BusinessLandingTemplateId;
  labelEs: string;
  labelPt: string;
  tag?: string;
}> = [
  { id: 'bento', labelEs: 'Bento Grid', labelPt: 'Bento Grid', tag: 'NEW' },
  { id: 'luxe', labelEs: 'Luxe Showcase', labelPt: 'Luxe Showcase', tag: 'NEW' },
  { id: 'editorial', labelEs: 'Editorial', labelPt: 'Editorial' },
  { id: 'modern', labelEs: 'Moderna', labelPt: 'Moderna' },
  { id: 'minimal', labelEs: 'Minimalista', labelPt: 'Minimalista' },
  { id: 'basic', labelEs: 'Básica', labelPt: 'Básica' },
];

export function LandingTemplatesShowcase({
  language,
  selectedNiche,
  onSelectNiche,
  onStartTrial,
}: LandingTemplatesShowcaseProps) {
  const isPt = language === 'pt-BR';
  const [template, setTemplate] = useState<BusinessLandingTemplateId>(
    () => RECOMMENDED_TEMPLATE_BY_NICHE[selectedNiche]
  );

  useEffect(() => {
    setTemplate(RECOMMENDED_TEMPLATE_BY_NICHE[selectedNiche]);
  }, [selectedNiche]);

  const previewBusiness: BusinessConfig = useMemo(() => {
    const cfg = getNicheConfig(selectedNiche);
    const name = cfg.sampleName[language];
    const localizedSlugMap: Record<BusinessNiche, { 'pt-BR': string; es: string }> = {
      barberia: { 'pt-BR': 'demo-barbearia', es: 'demo-barberia' },
      salon_unas: { 'pt-BR': 'demo-unhas', es: 'demo-unas' },
      estetica_pestanas: { 'pt-BR': 'demo-cilios', es: 'demo-pestanas' },
      salon_belleza: { 'pt-BR': 'demo-beleza', es: 'demo-belleza' },
      spa_estetica: { 'pt-BR': 'demo-spa', es: 'demo-spa' },
      clinica_salud: { 'pt-BR': 'demo-clinica', es: 'demo-clinica' },
      fitness_entrenamiento: { 'pt-BR': 'demo-fitness', es: 'demo-fitness' },
      tatuajes_arte: { 'pt-BR': 'demo-tattoo', es: 'demo-tatuajes' },
    };
    return {
      id: `preview-${selectedNiche}`,
      slug: localizedSlugMap[selectedNiche]?.[language] ?? `demo-${selectedNiche}`,
      niche: selectedNiche,
      name,
      category: cfg.category[language],
      address: cfg.sampleAddress[language],
      whatsappCountryCode: isPt ? '+55' : '+52',
      whatsappNumber: isPt ? '15999990000' : '5512345678',
      whatsapp: isPt ? '5515999990000' : '525512345678',
      timezone: isPt ? 'America/Sao_Paulo' : 'America/Mexico_City',
      language,
      status: 'active',
      subscriptionStatus: 'active',
      pin: '0000',
      cancelLimitHours: 3,
      hasProfessionals: true,
      professionals: cfg.sampleProfessionals[language].map((proName, idx) => ({
        id: `pro-prev-${idx}`,
        name: proName,
        pin: '0000',
        commissionPercent: 50,
        addedAt: '2026-01-01',
      })),
      hasBreak: false,
      breaks: [],
      blockedSlots: [],
      payment: {
        policy: 'none',
        fixedAmount: 0,
        percentAmount: 0,
        acceptedMethods: isPt ? ['pix', 'card'] : ['transfer', 'card'],
      },
      coverImage: cfg.coverImage,
      detailImage: cfg.detailImage,
      hours: [
        { key: 'lun', jsDay: 1, enabled: true, open: '09:00', close: '20:00' },
        { key: 'mar', jsDay: 2, enabled: true, open: '09:00', close: '20:00' },
        { key: 'mie', jsDay: 3, enabled: true, open: '09:00', close: '20:00' },
        { key: 'jue', jsDay: 4, enabled: true, open: '09:00', close: '20:00' },
        { key: 'vie', jsDay: 5, enabled: true, open: '09:00', close: '20:00' },
        { key: 'sab', jsDay: 6, enabled: true, open: '09:00', close: '18:00' },
        { key: 'dom', jsDay: 0, enabled: false, open: '10:00', close: '15:00' },
      ],
      services: cfg.presetServices.map((srv, idx) => ({
        id: `srv-prev-${idx}`,
        name: srv.name[language],
        description: srv.description[language],
        durationMin: srv.durationMin,
        price: srv.price[language],
      })),
      landingPage: {
        enabled: true,
        templateStyle: template,
        headline: isPt
          ? `${name} — Agendamento Online 24h`
          : `${name} — Reservas Online 24/7`,
        subheadline: cfg.copy[language].heroTagline,
        ctaLabel: isPt ? 'Agendar horário agora' : 'Reservar cita ahora',
        aboutTitle: isPt ? `Sobre ${name}` : `Sobre ${name}`,
        aboutText: isPt
          ? `Seu espaço de ${cfg.label['pt-BR'].toLowerCase()} com reserva em 30 segundos, lembrete automático no calendário e Passaporte Mágico QR.`
          : `Tu espacio de ${cfg.label.es.toLowerCase()} con reserva en 30 segundos, recordatorio automático en el calendario y Pase Mágico QR.`,
        highlights: isPt
          ? [
              'Agenda online 24h sem espera no WhatsApp',
              'Calendário Apple / Google (.ics) em 1 clique',
              'Notificações Push em tempo real no celular',
            ]
          : [
              'Agenda online 24/7 sin esperar en WhatsApp',
              'Calendario Apple / Google (.ics) en 1 clic',
              'Notificaciones Push en tiempo real en el celular',
            ],
        heroImage: cfg.coverImage,
      },
    };
  }, [isPt, language, selectedNiche, template]);

  return (
    <section
      id="plantillas"
      className="mx-auto max-w-6xl px-4 sm:px-6 pt-16 sm:pt-24 space-y-6"
    >
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="max-w-2xl space-y-2.5">
          <p className="text-xs font-medium uppercase tracking-[0.16em] text-[#C9A25B] inline-flex items-center gap-2">
            <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
            {isPt
              ? '6 designs editoriais · 8 nichos sob medida'
              : '6 diseños editoriales · 8 rubros a medida'}
          </p>
          <h2 className="font-display text-2xl sm:text-4xl font-semibold tracking-tight text-white [text-wrap:balance]">
            {isPt
              ? 'Cada negócio ganha sua própria página boutique — escolha o nicho e o estilo ao vivo.'
              : 'Cada negocio recibe su propia web boutique — cambia de rubro y estilo en vivo.'}
          </h2>
        </div>

        {/* Template switcher pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          {TEMPLATE_PILLS.map((pill) => {
            const active = template === pill.id;
            return (
              <button
                key={pill.id}
                type="button"
                onClick={() => setTemplate(pill.id)}
                className={`turno-pressable h-8 px-3 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                  active
                    ? 'bg-[#C9A25B] text-[#0B0C0E]'
                    : 'bg-[#121418] text-[#8E94A0] border border-white/[0.08] hover:text-white hover:border-white/20'
                }`}
              >
                <span>{isPt ? pill.labelPt : pill.labelEs}</span>
                {pill.tag && (
                  <span
                    className={`text-[9px] font-mono font-semibold px-1.5 py-0.5 rounded-sm ${
                      active ? 'bg-[#0B0C0E]/20 text-[#0B0C0E]' : 'bg-[#C9A25B]/15 text-[#C9A25B]'
                    }`}
                  >
                    {pill.tag}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* 8-Niche Selector Bar */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 no-scrollbar">
        {NICHE_LIST.map((id) => {
          const active = selectedNiche === id;
          return (
            <button
              key={id}
              type="button"
              onClick={() => onSelectNiche(id)}
              className={`turno-pressable h-9 px-3.5 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer ${
                active
                  ? 'bg-[#F4F4F5] text-[#0B0C0E] font-semibold'
                  : 'bg-[#121418] text-[#8E94A0] border border-white/[0.08] hover:text-white hover:border-white/20'
              }`}
            >
              {NICHE_CONFIGS[id].label[language]}
            </button>
          );
        })}
      </div>

      {/* Live Browser Mockup running the real BusinessLandingPage */}
      <div className="rounded-xl border border-white/[0.10] bg-[#121418] overflow-hidden">
        <div className="h-10 px-4 border-b border-white/[0.08] bg-[#0E1014] flex items-center justify-between gap-3">
          <div className="flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
            <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
            <span className="h-2.5 w-2.5 rounded-full bg-white/15" />
          </div>
          <div className="text-[11px] font-mono text-[#8E94A0] truncate">
            agenda.sorocuba.com.br/b/{previewBusiness.slug} ·{' '}
            <span className="text-[#C9A25B] uppercase">{template}</span>
          </div>
          <button
            type="button"
            onClick={onStartTrial}
            className="text-[11px] font-semibold text-[#C9A25B] hover:underline shrink-0 cursor-pointer"
          >
            {isPt ? 'Quero esse visual →' : 'Quiero este diseño →'}
          </button>
        </div>

        <div className="max-h-[600px] overflow-y-auto">
          <BusinessLandingPage
            business={previewBusiness}
            language={language}
            onBook={onStartTrial}
            previewMode
          />
        </div>
      </div>

      {/* Capabilities Highlights Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="wow-card rounded-xl bg-[#121418] border border-white/[0.08] p-4 flex items-start gap-3">
          <CalendarPlus className="w-5 h-5 text-[#C9A25B] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="text-xs font-semibold text-white">
              {isPt ? 'Calendário Apple & Google (.ics)' : 'Calendario Apple & Google (.ics)'}
            </p>
            <p className="text-[11px] text-[#8E94A0] mt-0.5 leading-relaxed">
              {isPt
                ? 'Seus clientes salvam o horário em 1 toque com lembrete automático 30 min antes.'
                : 'Tus clientes guardan la cita en 1 toque con recordatorio automático 30 min antes.'}
            </p>
          </div>
        </div>
        <div className="wow-card rounded-xl bg-[#121418] border border-white/[0.08] p-4 flex items-start gap-3">
          <BellRing className="w-5 h-5 text-[#2FB380] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="text-xs font-semibold text-white">
              {isPt ? 'Push real em segundo plano' : 'Push real en segundo plano'}
            </p>
            <p className="text-[11px] text-[#8E94A0] mt-0.5 leading-relaxed">
              {isPt
                ? 'Receba alertas no celular mesmo com o app fechado a cada novo agendamento ou Pix.'
                : 'Recibe alertas en tu celular incluso con la app cerrada ante cada cita o anticipo.'}
            </p>
          </div>
        </div>
        <div className="wow-card rounded-xl bg-[#121418] border border-white/[0.08] p-4 flex items-start gap-3">
          <LayoutGrid className="w-5 h-5 text-[#C9A25B] shrink-0 mt-0.5" aria-hidden="true" />
          <div>
            <p className="text-xs font-semibold text-white">
              {isPt ? 'Troque o visual em 1 clique' : 'Cambia el diseño en 1 clic'}
            </p>
            <p className="text-[11px] text-[#8E94A0] mt-0.5 leading-relaxed">
              {isPt
                ? 'Bento Grid, Luxe Showcase, Editorial ou Minimalista — sem mexer em código.'
                : 'Bento Grid, Luxe Showcase, Editorial o Minimalista — sin tocar código.'}
            </p>
          </div>
        </div>
      </div>
    </section>
  );
}
