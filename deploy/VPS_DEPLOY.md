# Guía de Despliegue en VPS Propio (Ubuntu / Debian)

Esta guía te deja **Turno — Reservas Locales** corriendo en tu VPS con HTTPS, reinicio automático y persistencia local 100% en disco (`data/turno.db` en SQLite WAL, `data/server-state.json`, `data/chat-store.json` y `data/media/`).

> **Nota de arquitectura:** Firebase/Firestore está desactivado en el cliente (`src/lib/firebase.ts` es un stub local). Toda la persistencia de negocios, citas, chats, webhooks y media vive directamente en el directorio `data/` de tu servidor VPS.

---

## Paso 0: Subir el proyecto y configurar `.env`

Sube el proyecto a tu VPS (por ejemplo en `/var/www/turno`) vía `git clone` o `scp`/`rsync`, y crea tu archivo `.env`:

```bash
cd /var/www/turno
cp .env.example .env
nano .env
```

Completa al menos estas variables:
- `NODE_ENV=production`
- `APP_URL=https://tu-dominio.com`
- `GEMINI_API_KEY=...`
- `SUPER_ADMIN_PASSCODE=...`
- `SESSION_SECRET=$(openssl rand -hex 32)` (genera una clave aleatoria de 64 caracteres)
- `VITE_SUPER_ADMIN_EMAIL=tu-correo@gmail.com`
- `VITE_ENABLE_DEMO_BAR=false`
- `STRIPE_SECRET_KEY` / `STRIPE_WEBHOOK_SECRET` (si cobras en USD/internacional)
- `MERCADOPAGO_ACCESS_TOKEN` / `MERCADOPAGO_WEBHOOK_SECRET` (si cobras en Brasil/Pix)

> **Importante:** Las variables `VITE_*` se incrustan durante `npm run build`. Si cambias `VITE_SUPER_ADMIN_EMAIL` o `VITE_ENABLE_DEMO_BAR`, vuelve a ejecutar `npm run build` (o reconstruye la imagen Docker).

---

## Opción A (Recomendada): Node.js 22 + PM2

```bash
cd /var/www/turno
npm ci
npm run build
sudo npm install -g pm2
pm2 start ecosystem.config.cjs
pm2 save
pm2 startup
```

Comandos útiles:
```bash
pm2 status
pm2 logs turno-app
pm2 restart turno-app
```

---

## Opción B: Docker Compose

```bash
cd /var/www/turno
docker compose up -d --build
docker compose logs -f turno
```

Verifica que responde:
```bash
curl http://127.0.0.1:3000/api/health
```

---

## Paso final: Nginx + SSL gratis (Let's Encrypt)

```bash
sudo apt update && sudo apt install -y nginx certbot python3-certbot-nginx
sudo cp /var/www/turno/deploy/nginx.conf.example /etc/nginx/sites-available/turno
sudo nano /etc/nginx/sites-available/turno   # Cambia tu-dominio.com por tu dominio
sudo ln -sf /etc/nginx/sites-available/turno /etc/nginx/sites-enabled/turno
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d tu-dominio.com -d www.tu-dominio.com
```

---

## Checklist antes de lanzar campañas de marketing

1. **Variables de seguridad obligatorias:** Confirma que `.env` tenga `NODE_ENV=production`, `SUPER_ADMIN_PASSCODE` robusto, `SESSION_SECRET` aleatorio (64 hex chars), `ALLOW_SIMULATED_PAYMENTS=false` y `VITE_ENABLE_DEMO_BAR=false` (recompila con `npm run build` si cambiaste variables `VITE_*`).
2. **Webhooks en producción:**
   - Stripe: `https://tu-dominio.com/api/webhooks/stripe` (`checkout.session.completed`)
   - Mercado Pago: `https://tu-dominio.com/api/webhooks/mercadopago`
3. **Verificación final:** Abre `https://tu-dominio.com/api/health` y confirma que `env` sea `"production"`, que SQLite WAL esté activo y que tus pasarelas aparezcan en `true`.
4. **Respaldo automático del VPS (obligatorio, sin Firestore):** Haz backup periódico fuera del servidor de todo `/var/www/turno/data/` — especialmente `turno.db` (usando `sqlite3 /var/www/turno/data/turno.db ".backup /backups/turno-$(date +%F).db"` para una copia consistente en modo WAL), `server-state.json`, `chat-store.json` y `media/`.
