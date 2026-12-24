import { driver } from 'driver.js';
import 'driver.js/dist/driver.css';
import type { AppLanguage } from '../types';

/**
 * Interactive step-by-step onboarding tour for new business owners powered by Driver.js.
 */
export function startOwnerOnboardingTour(language: AppLanguage): void {
  const isPt = language === 'pt-BR';

  const tour = driver({
    showProgress: true,
    animate: true,
    nextBtnText: isPt ? 'Próximo →' : 'Siguiente →',
    prevBtnText: isPt ? '← Anterior' : '← Anterior',
    doneBtnText: isPt ? 'Entendi!' : '¡Listo!',
    steps: [
      {
        popover: {
          title: isPt ? 'Bem-vindo ao seu painel Turno!' : '¡Bienvenido a tu panel de Turno!',
          description: isPt
            ? 'Em menos de 1 minuto você vai dominar sua agenda 24h, finanças em PDF, página web e notificações Push.'
            : 'En menos de 1 minuto dominarás tu agenda 24/7, finanzas en PDF, página web y notificaciones Push.',
        },
      },
      {
        element: '[data-tour="admin-agenda"]',
        popover: {
          title: isPt ? 'Agenda + Calendário Semanal' : 'Agenda + Calendario Semanal',
          description: isPt
            ? 'Alterne entre Lista e Calendário interativo (FullCalendar) para ver todos os horários da semana.'
            : 'Alterna entre Lista y Calendario interactivo (FullCalendar) para ver toda tu semana de un vistazo.',
        },
      },
      {
        element: '[data-tour="admin-finance"]',
        popover: {
          title: isPt ? 'Finanças, Gráficos e Relatório PDF' : 'Finanzas, Gráficas y Reporte PDF',
          description: isPt
            ? 'Veja gráficos de faturamento e baixe seu relatório de caixa em PDF com 1 clique.'
            : 'Visualiza gráficas de ingresos y descarga tu reporte de caja en PDF con 1 clic.',
        },
      },
      {
        element: '[data-tour="admin-landing"]',
        popover: {
          title: isPt ? 'Sua Página Web de Luxo' : 'Tu Página Web de Lujo',
          description: isPt
            ? 'Escolha entre 6 designs (incluindo Bento Grid e Luxe Showcase) e recorte suas fotos no tamanho perfeito.'
            : 'Elige entre 6 diseños (incluyendo Bento Grid y Luxe Showcase) y recorta tus fotos al tamaño perfecto.',
        },
      },
      {
        element: '[data-tour="admin-notifications"]',
        popover: {
          title: isPt ? 'Push em segundo plano + Lembretes' : 'Push en segundo plano + Recordatorios',
          description: isPt
            ? 'Ative as notificações Push para receber alertas no celular mesmo com o app fechado.'
            : 'Activa las notificaciones Push para recibir alertas en el celular incluso con la app cerrada.',
        },
      },
    ],
  });

  tour.drive();
}
