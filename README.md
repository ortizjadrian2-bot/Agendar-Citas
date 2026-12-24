# Turno — Reservas Locales

Sistema SaaS de agendamiento de citas 24/7 para negocios locales (barberías, salones, spas, clínicas, estudios) con verificación de comprobantes por IA, cobro de anticipos (Stripe / Mercado Pago Pix), Pase Mágico para clientes y consola Super Admin (`/sistema`).

## 1. Ejecución local

```bash
npm install
cp .env.example .env
# Edita .env con tus claves (al menos GEMINI_API_KEY)
npm run dev
```

Abre `http://localhost:3000`.

* Para probar la barra flotante de navegación demo en producción, agrega `?demo=1` a la URL.

## 2. Preparación para Producción y Marketing

1. **Variables de entorno (`.env` o panel de secretos de tu hosting):**
   * `NODE_ENV=production`
   * `APP_URL=https://tu-dominio.com`
   * `GEMINI_API_KEY` (y opcionalmente `GEMINI_API_KEY_BACKUP`, `GROQ_API_KEY`, `MISTRAL_API_KEY`, `OPENROUTER_API_KEY`)
   * `STRIPE_SECRET_KEY` y `STRIPE_WEBHOOK_SECRET` (para cobros internacionales / `es`)
   * `MERCADOPAGO_ACCESS_TOKEN` y `MERCADOPAGO_WEBHOOK_SECRET` (para cobros Pix en Brasil / `pt-BR`)
   * `SUPER_ADMIN_PASSCODE` y `SESSION_SECRET` (cadena aleatoria de 32+ caracteres)
   * `VITE_SUPER_ADMIN_EMAIL` (tu correo de Google para acceso Super Admin)
   * `VITE_ENABLE_DEMO_BAR=false`
2. **Firebase propio:**
   * Reemplaza `firebase-applet-config.json` con las credenciales de tu proyecto Firebase.
   * Actualiza el correo Super Admin en `firestore.rules` (línea 37) y despliega las reglas (`firebase deploy --only firestore:rules`).
3. **Webhooks de pago:**
   * Stripe: apunta a `https://tu-dominio.com/api/webhooks/stripe` (evento `checkout.session.completed`).
   * Mercado Pago: apunta a `https://tu-dominio.com/api/webhooks/mercadopago`.
4. **Compilar e iniciar en producción:**

```bash
npm run lint
npm run build
NODE_ENV=production npm start
```

> El servidor persiste hashes antifraude, confirmaciones de webhooks, precios base y estado de sesión en `data/server-state.json` (configurable con `SERVER_DATA_DIR`). Si despliegas en contenedores efímeros, monta un volumen persistente en `/app/data`.
