import { useState } from 'react';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  CreditCard,
  ExternalLink,
  HelpCircle,
  Landmark,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { AppLanguage, PaymentConfig } from '../types';
import { detectPixKeyTypeLabel } from '../utils/pixBrCode';
import {
  parseValidStripeConnectAccountId,
  parseValidStripePaymentLink,
} from '../utils/stripeValidation';
import { formatCurrency } from '../utils/scheduling';

interface OwnerPaymentSetupGuideProps {
  language: AppLanguage;
  payment: PaymentConfig;
}

export function OwnerPaymentSetupGuide({
  language,
  payment,
}: OwnerPaymentSetupGuideProps) {
  const isPt = language === 'pt-BR';
  const [showTutorial, setShowTutorial] = useState(false);

  const bank = payment.bankDetails;
  const hasPolicy = payment.policy !== 'none';
  const hasBankAccount = Boolean(bank?.accountIdentifier?.trim());
  const hasHolderName = Boolean(bank?.accountHolder?.trim());
  const validStripeLink = parseValidStripePaymentLink(bank?.stripePaymentLink);
  const validStripeConnect = parseValidStripeConnectAccountId(bank?.stripeConnectAccountId);
  const pixType = isPt ? detectPixKeyTypeLabel(bank?.accountIdentifier ?? '') : null;

  const step1Done = hasPolicy;
  const step2Done = hasBankAccount || Boolean(validStripeLink) || Boolean(validStripeConnect);
  const step3Done =
    hasPolicy &&
    ((payment.verificationMode ?? 'hybrid') === 'gateway_auto' ||
      (payment.aiAutoApprove ?? true));

  const completedCount = [step1Done, step2Done, step3Done].filter(Boolean).length;
  const allReady = completedCount === 3;

  const step1Summary = !hasPolicy
    ? isPt
      ? 'Atualmente sem sinal obrigatório. Escolha valor fixo ou porcentagem abaixo.'
      : 'Actualmente sin anticipo obligatorio. Elige monto fijo o porcentaje abajo.'
    : payment.policy === 'fixed_deposit'
      ? isPt
        ? `Sinal fixo configurado: ${formatCurrency(payment.fixedAmount, language)}`
        : `Anticipo fijo configurado: ${formatCurrency(payment.fixedAmount, language)}`
      : isPt
        ? `Sinal configurado: ${payment.percentAmount}% do serviço`
        : `Anticipo configurado: ${payment.percentAmount}% del servicio`;

  const connectedChannels: string[] = [];
  if (hasBankAccount) {
    connectedChannels.push(
      pixType
        ? `Pix (${pixType})`
        : bank?.bankName?.trim() || (isPt ? 'Conta / Pix' : 'Cuenta bancaria')
    );
  }
  if (validStripeLink) {
    connectedChannels.push(isPt ? 'Link Stripe' : 'Enlace Stripe');
  }
  if (validStripeConnect) {
    connectedChannels.push('Stripe Connect');
  }

  const step2Summary = step2Done
    ? isPt
      ? `Pronto para receber em: ${connectedChannels.join(' · ')}${
          hasBankAccount && !hasHolderName ? ' (adicione o nome do titular para a IA validar melhor)' : ''
        }`
      : `Listo para recibir en: ${connectedChannels.join(' · ')}${
          hasBankAccount && !hasHolderName ? ' (agrega el nombre del titular para mayor precisión IA)' : ''
        }`
    : isPt
      ? 'Preencha sua Chave Pix / conta bancária ou cole seu link do Stripe abaixo.'
      : 'Ingresa tu cuenta bancaria / Zelle / SPEI o pega tu enlace de Stripe abajo.';

  const step3Summary = !hasPolicy
    ? isPt
      ? 'Disponível assim que você ativar o sinal no passo 1.'
      : 'Disponible en cuanto actives el anticipo en el paso 1.'
    : (payment.verificationMode ?? 'hybrid') === 'gateway_auto'
      ? isPt
        ? 'Confirmação automática por gateway ativada.'
        : 'Confirmación automática por pasarela activada.'
      : (payment.aiAutoApprove ?? true)
        ? isPt
          ? 'IA verifica comprovantes automaticamente e aprova reservas válidas sem trabalho manual.'
          : 'La IA verifica comprobantes automáticamente y aprueba citas válidas sin que revises una por una.'
        : isPt
          ? 'Modo revisão manual ativo — você aprova cada comprovante em 1 toque na agenda.'
          : 'Modo revisión manual activo — tú apruebas cada comprobante en 1 toque en tu agenda.';

  const steps = [
    {
      num: '01',
      done: step1Done,
      title: isPt ? 'Defina seu sinal' : 'Elige tu anticipo',
      desc: step1Summary,
    },
    {
      num: '02',
      done: step2Done,
      title: isPt ? 'Cadastre suas contas' : 'Agrega tus cuentas de cobro',
      desc: step2Summary,
    },
    {
      num: '03',
      done: step3Done,
      title: isPt ? 'Confirmação automática' : 'Verificación automática',
      desc: step3Summary,
    },
  ];

  return (
    <div className="glass-surface rounded-3xl p-5 sm:p-6 space-y-4 border border-white/[0.08]">
      {/* Header + Live Readiness Progress */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div
            className={`h-10 w-10 rounded-2xl flex items-center justify-center shrink-0 border ${
              allReady
                ? 'bg-emerald-500/15 border-emerald-400/35 text-emerald-300'
                : 'bg-[var(--niche-accent-soft)] border-[var(--niche-accent-border-subtle)] text-[var(--niche-accent)]'
            }`}
          >
            {allReady ? (
              <CheckCircle2 className="h-5 w-5" aria-hidden="true" />
            ) : (
              <ShieldCheck className="h-5 w-5" aria-hidden="true" />
            )}
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="niche-display text-base sm:text-lg font-semibold text-white">
                {allReady
                  ? isPt
                    ? 'Pronto para receber direto nas suas contas'
                    : 'Listo para cobrar directo en tus cuentas'
                  : isPt
                    ? 'Configure seus recebimentos em 3 passos'
                    : 'Configura tus cobros en 3 pasos'}
              </h2>
              <span
                className={`font-mono text-xs font-semibold tabular-nums ${
                  allReady ? 'text-emerald-300' : 'text-[var(--niche-accent)]'
                }`}
              >
                · {completedCount}/3
              </span>
            </div>
            <p className="mt-0.5 text-xs text-zinc-400 leading-relaxed">
              {allReady
                ? isPt
                  ? '100% dos sinais caem direto no seu banco ou Stripe. Você altera seus dados quando quiser.'
                  : 'El 100% de tus anticipos cae directo en tu banco o Stripe. Puedes cambiar tus cuentas cuando quieras.'
                : isPt
                  ? 'Você mesmo configura suas contas aqui — o dinheiro dos clientes vai direto para você, sem intermediários.'
                  : 'Tú mismo configuras tus cuentas aquí — el dinero de tus clientes entra directo a tu banco o Stripe, sin intermediarios.'}
            </p>
          </div>
        </div>

        <button
          type="button"
          aria-expanded={showTutorial}
          onClick={() => setShowTutorial((v) => !v)}
          className="self-start sm:self-center min-h-[40px] px-3.5 rounded-xl bg-white/[0.06] hover:bg-white/[0.11] border border-white/10 text-xs font-medium text-zinc-200 inline-flex items-center gap-1.5 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <HelpCircle className="h-3.5 w-3.5 text-[var(--niche-accent)] shrink-0" aria-hidden="true" />
          <span>{isPt ? 'Como configurar' : 'Cómo configurar'}</span>
          {showTutorial ? (
            <ChevronUp className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5 text-zinc-400" aria-hidden="true" />
          )}
        </button>
      </div>

      {/* Subtle Progress Rail */}
      <div className="h-1.5 w-full rounded-full bg-white/[0.07] overflow-hidden">
        <div
          className={`h-full rounded-full transition-all duration-300 ${
            allReady ? 'bg-emerald-400' : 'bg-[var(--niche-accent)]'
          }`}
          style={{ width: `${Math.round((completedCount / 3) * 100)}%` }}
        />
      </div>

      {/* 3-Step Self-Setup Checklist */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
        {steps.map((step) => (
          <div
            key={step.num}
            className={`rounded-2xl p-3.5 border transition-colors ${
              step.done
                ? 'bg-emerald-500/[0.07] border-emerald-400/25'
                : 'bg-black/25 border-white/[0.08]'
            }`}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] font-semibold text-zinc-400">
                {step.num}
              </span>
              {step.done ? (
                <span className="h-5 w-5 rounded-full bg-emerald-500/20 border border-emerald-400/40 text-emerald-300 flex items-center justify-center shrink-0">
                  <Check className="h-3 w-3" aria-hidden="true" />
                </span>
              ) : (
                <span className="text-[10px] font-medium text-[var(--niche-accent)]">
                  {isPt ? 'Pendente' : 'Pendiente'}
                </span>
              )}
            </div>
            <div className="mt-1.5 text-xs sm:text-sm font-semibold text-white">
              {step.title}
            </div>
            <p className="mt-1 text-[11px] text-zinc-400 leading-relaxed">{step.desc}</p>
          </div>
        ))}
      </div>

      {/* Collapsible Self-Service Guide for Bank/Pix & Stripe Payment Links */}
      {showTutorial && (
        <div className="pt-3 border-t border-white/[0.08] grid grid-cols-1 md:grid-cols-2 gap-3">
          {/* Guide A: Bank Transfer / Pix Direct (0% fee) */}
          <div className="rounded-2xl bg-black/30 border border-white/[0.08] p-4 space-y-2.5">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-white">
              <Landmark className="h-4 w-4 text-[var(--niche-accent)] shrink-0" aria-hidden="true" />
              <span>
                {isPt
                  ? 'Receber por Pix ou Transferência (0% taxa)'
                  : 'Cobrar por Transferencia / Zelle / SPEI (0% comisión)'}
              </span>
            </div>
            <ol className="space-y-1.5 text-xs text-zinc-300 list-decimal pl-4 leading-relaxed">
              <li>
                {isPt
                  ? 'Em "Dados da conta", informe seu banco (Nubank, Itaú, Inter...) e o nome exato do titular.'
                  : 'En "Datos de cuenta", escribe tu banco o app (Zelle, SPEI, Nequi, Yape, Bizum…) y tu nombre exacto como titular.'}
              </li>
              <li>
                {isPt
                  ? 'Cole sua Chave Pix (CPF, CNPJ, e-mail, celular ou aleatória). O QR Code Pix é gerado na hora com valor exato.'
                  : 'Pega tu número de cuenta, CLABE, correo Zelle o teléfono donde recibes el dinero.'}
              </li>
              <li>
                {isPt
                  ? 'Deixe a auto-aprovação IA ativa: ela confere valor, titular e bloqueia prints repetidos automaticamente.'
                  : 'Deja activa la auto-aprobación IA: valida monto, titular y bloquea comprobantes repetidos automáticamente.'}
              </li>
            </ol>
          </div>

          {/* Guide B: Owner's Own Stripe Payment Link */}
          <div className="rounded-2xl bg-black/30 border border-white/[0.08] p-4 space-y-2.5 flex flex-col justify-between">
            <div className="space-y-2.5">
              <div className="flex items-center gap-2 text-xs sm:text-sm font-semibold text-white">
                <CreditCard className="h-4 w-4 text-[var(--niche-accent)] shrink-0" aria-hidden="true" />
                <span>
                  {isPt
                    ? 'Receber com Cartão no seu próprio Stripe'
                    : 'Cobrar con Tarjeta en tu propio Stripe'}
                </span>
              </div>
              <ol className="space-y-1.5 text-xs text-zinc-300 list-decimal pl-4 leading-relaxed">
                <li>
                  {isPt
                    ? 'Acesse sua conta do Stripe e abra a aba "Links de pagamento" (Payment Links).'
                    : 'Entra a tu cuenta de Stripe y abre la sección "Enlaces de pago" (Payment Links).'}
                </li>
                <li>
                  {isPt
                    ? 'Crie um link com o valor do seu sinal (ou permita o cliente digitar o valor) e clique em Criar.'
                    : 'Crea un enlace con el monto de tu anticipo (o permite que el cliente escriba el monto) y haz clic en Crear.'}
                </li>
                <li>
                  {isPt
                    ? 'Copie o link (https://buy.stripe.com/...) e cole abaixo em "Link de Pagamento Stripe".'
                    : 'Copia el enlace (https://buy.stripe.com/...) y pégalo abajo en "Enlace de Pago de Stripe".'}
                </li>
              </ol>
            </div>

            <div className="pt-2 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07]">
              <span className="inline-flex items-center gap-1.5 text-[11px] text-zinc-400">
                <Sparkles className="h-3.5 w-3.5 text-[var(--niche-accent)] shrink-0" aria-hidden="true" />
                <span>
                  {isPt ? 'Sem chaves secretas ou código' : 'Sin llaves secretas ni código'}
                </span>
              </span>
              <a
                href="https://dashboard.stripe.com/payment-links"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-xs font-semibold text-[var(--niche-accent)] hover:underline"
              >
                <span>{isPt ? 'Abrir Stripe Payment Links' : 'Abrir Stripe Payment Links'}</span>
                <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
              </a>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
