import { useEffect } from 'react';
import { ShieldCheck, FileText, X } from 'lucide-react';
import type { AppLanguage } from '../types';

export type LegalDocType = 'privacy' | 'terms';

interface LegalModalProps {
  doc: LegalDocType | null;
  language: AppLanguage;
  supportWhatsappHref?: string;
  onClose: () => void;
}

export function LegalModal({
  doc,
  language,
  supportWhatsappHref,
  onClose,
}: LegalModalProps) {
  const isPt = language === 'pt-BR';

  useEffect(() => {
    if (!doc) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [doc, onClose]);

  if (!doc) return null;

  const isPrivacy = doc === 'privacy';
  const title = isPrivacy
    ? isPt
      ? 'Política de Privacidade (LGPD)'
      : 'Política de Privacidad (LGPD / Protección de Datos)'
    : isPt
      ? 'Termos de Uso'
      : 'Términos de Uso';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 sm:p-6"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[85dvh] flex flex-col rounded-2xl border border-white/[0.10] bg-[#121418] text-[#F4F4F5] shadow-2xl overflow-hidden"
      >
        <div className="px-5 py-4 border-b border-white/[0.08] bg-[#161920] flex items-center justify-between gap-3 shrink-0">
          <div className="flex items-center gap-2.5 min-w-0">
            {isPrivacy ? (
              <ShieldCheck className="w-4 h-4 text-[#C9A25B] shrink-0" aria-hidden="true" />
            ) : (
              <FileText className="w-4 h-4 text-[#C9A25B] shrink-0" aria-hidden="true" />
            )}
            <h2 className="font-display text-sm sm:text-base font-semibold text-white truncate">
              {title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label={isPt ? 'Fechar' : 'Cerrar'}
            className="h-8 w-8 rounded-lg border border-white/[0.08] bg-[#121418] text-[#8E94A0] hover:text-white flex items-center justify-center cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 sm:p-6 overflow-y-auto space-y-4 text-xs sm:text-sm text-[#C8CDD5] leading-relaxed">
          <p className="text-[11px] font-mono text-[#8E94A0]">
            {isPt
              ? 'Última atualização: Dezembro de 2026 · Plataforma Turno (agenda.sorocuba.com.br)'
              : 'Última actualización: Diciembre de 2026 · Plataforma Turno (agenda.sorocuba.com.br)'}
          </p>

          {isPrivacy ? (
            isPt ? (
              <>
                <section className="space-y-1.5">
                  <h3 className="font-semibold text-white">1. Dados coletados e finalidade (LGPD — Lei nº 13.709/2018)</h3>
                  <p>
                    A plataforma <strong>Turno</strong> coleta estritamente os dados necessários para o funcionamento
                    do agendamento online e da gestão comercial: nome, telefone/WhatsApp, e-mail opcional, histórico de
                    agendamentos, preferências de serviço e comprovantes de sinal enviados voluntariamente pelo cliente.
                  </p>
                </section>
                <section className="space-y-1.5">
                  <h3 className="font-semibold text-white">2. Base legal e uso de Inteligência Artificial</h3>
                  <p>
                    O tratamento é realizado para execução de contrato e atendimento de agendamentos (art. 7º, V da LGPD).
                    Comprovantes de pagamento Pix/transferência podem ser analisados automaticamente por modelos de IA
                    exclusivamente para validação antifraude de valor e destinatário, sem compartilhamento com terceiros
                    para fins publicitários.
                  </p>
                </section>
                <section className="space-y-1.5">
                  <h3 className="font-semibold text-white">3. Armazenamento, segurança e retenção</h3>
                  <p>
                    Os dados são armazenados em servidor dedicado com criptografia em trânsito (HTTPS/TLS), credenciais
                    sensíveis cifradas em repouso e backups diários consistentes. Não vendemos nem cedemos bases de
                    clientes a terceiros.
                  </p>
                </section>
                <section className="space-y-1.5">
                  <h3 className="font-semibold text-white">4. Direitos do titular</h3>
                  <p>
                    Você pode solicitar acesso, correção, portabilidade ou exclusão dos seus dados pessoais a qualquer
                    momento diretamente com o estabelecimento onde agendou ou pelo nosso canal oficial de suporte.
                  </p>
                </section>
              </>
            ) : (
              <>
                <section className="space-y-1.5">
                  <h3 className="font-semibold text-white">1. Datos recopilados y finalidad</h3>
                  <p>
                    La plataforma <strong>Turno</strong> recopila únicamente los datos necesarios para gestionar reservas
                    online y operación comercial: nombre, número de WhatsApp/teléfono, correo electrónico opcional,
                    historial de citas y comprobantes de anticipo cargados voluntariamente por el cliente.
                  </p>
                </section>
                <section className="space-y-1.5">
                  <h3 className="font-semibold text-white">2. Validación de comprobantes con IA</h3>
                  <p>
                    Los comprobantes de transferencia o Pix pueden ser analizados automáticamente mediante IA únicamente
                    para confirmar monto, destinatario y evitar duplicados antifraude. Nunca vendemos ni compartimos datos
                    de clientes con terceros para fines publicitarios.
                  </p>
                </section>
                <section className="space-y-1.5">
                  <h3 className="font-semibold text-white">3. Seguridad y resguardo</h3>
                  <p>
                    Toda la información se transmite cifrada mediante HTTPS/TLS, las claves sensibles se guardan cifradas
                    y se realizan respaldos diarios automatizados.
                  </p>
                </section>
                <section className="space-y-1.5">
                  <h3 className="font-semibold text-white">4. Derechos del titular (LGPD / Habeas Data)</h3>
                  <p>
                    Puedes solicitar acceso, rectificación o eliminación de tus datos personales en cualquier momento a
                    través del negocio donde reservaste o mediante nuestro canal oficial de soporte.
                  </p>
                </section>
              </>
            )
          ) : isPt ? (
            <>
              <section className="space-y-1.5">
                <h3 className="font-semibold text-white">1. Objeto do serviço</h3>
                <p>
                  O <strong>Turno</strong> fornece software como serviço (SaaS) para criação de páginas de agendamento
                  online 24/7, gestão de equipe, controle financeiro e validação de sinais para negócios locais.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-semibold text-white">2. Período de teste, planos e cancelamento</h3>
                <p>
                  Novas contas contam com 14 dias grátis completos sem obrigatoriedade de cartão. Após o teste, o negócio
                  escolhe o ciclo desejado (mensal, trimestral, semestral ou anual) e pode cancelar ou alterar o plano
                  sem multas de fidelidade.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-semibold text-white">3. Responsabilidade sobre serviços e pagamentos</h3>
                <p>
                  Cada estabelecimento cadastrado é o único responsável pelos serviços prestados, valores cobrados,
                  políticas de cancelamento/reembolso e dados bancários ou chaves Pix configuradas em seu painel.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-semibold text-white">4. Uso aceitável</h3>
                <p>
                  É proibido utilizar a plataforma para atividades ilícitas, envio de spam automatizado não autorizado ou
                  tentativas de violação de segurança. Contas em desacordo podem ser suspensas preventivamente.
                </p>
              </section>
            </>
          ) : (
            <>
              <section className="space-y-1.5">
                <h3 className="font-semibold text-white">1. Objeto del servicio</h3>
                <p>
                  <strong>Turno</strong> provee software como servicio (SaaS) para páginas de reservas online 24/7,
                  administración de equipos, control financiero y validación de anticipos para negocios locales.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-semibold text-white">2. Prueba gratuita, planes y cancelación</h3>
                <p>
                  Cada negocio nuevo dispone de 14 días de prueba gratuita sin tarjeta obligatoria. Posteriormente puede
                  elegir un plan mensual, trimestral, semestral o anual y cancelar en cualquier momento sin permanencia.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-semibold text-white">3. Responsabilidad sobre servicios y cobros</h3>
                <p>
                  Cada comercio registrado es el único responsable por los servicios prestados, precios publicados,
                  políticas de cancelación/reembolso y cuentas bancarias o pasarelas configuradas en su panel.
                </p>
              </section>
              <section className="space-y-1.5">
                <h3 className="font-semibold text-white">4. Uso aceptable</h3>
                <p>
                  Queda prohibido el uso de la plataforma para actividades ilícitas, spam automatizado o intentos de
                  acceso no autorizado. Turno podrá suspender cuentas que incumplan estas condiciones.
                </p>
              </section>
            </>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-white/[0.08] bg-[#161920] flex flex-wrap items-center justify-between gap-3 shrink-0">
          {supportWhatsappHref ? (
            <a
              href={supportWhatsappHref}
              target="_blank"
              rel="noopener noreferrer"
              className="text-xs font-medium text-[#C9A25B] hover:underline"
            >
              {isPt ? 'Falar com suporte / encarregado de dados →' : 'Contactar soporte / privacidad →'}
            </a>
          ) : (
            <span className="text-[11px] text-[#8E94A0]">agenda.sorocuba.com.br</span>
          )}
          <button
            type="button"
            onClick={onClose}
            className="h-9 px-4 rounded-lg bg-[#C9A25B] hover:bg-[#D6B26E] text-[#0B0C0E] text-xs font-semibold cursor-pointer"
          >
            {isPt ? 'Entendi' : 'Entendido'}
          </button>
        </div>
      </div>
    </div>
  );
}
