# jarvis-universal-monetization — intégration

Module : produits **et** abonnements, paiement AfriPay, **modale** email → payer → attente téléphone, **OTP SMS auto** (WebOTP) sur *ta* page au retour.

Ne recrée pas l’UI des moyens de paiement ni un OTP serveur maison : AfriPay + téléphone confirment ; WebOTP ne fait que remplir le champ sur ton site.

## Flux

```text
Modale (email)
   → POST /api/monetization/checkout  (offre produit|abo)
   → AfriPay checkout (LumiCash / EcoCash / Bancobu)
   → Confirmation téléphone
   → Retour ?monetization=waiting
   → Modale étape waiting : polling + WebOTP auto
   → webhook success → download / abo actif
```

## Checklist projet

1. `node .../jarvis-universal-monetization/src/cli.js init <projet>`
2. Remplir `AFRIPAY_*` + `FRONTEND_URL`
3. Adapter `monetization/catalog.json`
4. Monter Express (`express-mount.snippet.js`)
5. Brancher `MonetizationModal` / `MonetizationTrigger`
6. Webhook AfriPay : `https://TON-API/api/payment/webhook/afripay`
7. Test : `node .../jarvis-universal-afripay/src/cli.js test-callback`

## Endpoints

| Méthode | Route | Rôle |
|---------|-------|------|
| GET | `/api/monetization/offers` | Catalogue |
| POST | `/api/monetization/checkout` | Offre → AfriPay ou FREE |
| GET | `/api/monetization/subscription/me` | Abo actif |
| POST | `/api/payment/initiate` | AfriPay brut |
| POST | `/api/payment/webhook/afripay` | Callback |
| GET | `/api/payment/:id/status` | Polling UI |

## WebOTP (OTP auto sur téléphone)

- Composant : `AutoOtpInput` + hook `useWebOtp`
- Marche surtout **Android Chrome** sur **ton** domaine
- Le SMS doit idéalement contenir le domaine (format WebOTP)
- Sur la page AfriPay externe : hors de ton contrôle

## Projets

| Projet | Offres typiques |
|--------|-----------------|
| Kaspersky | `product` licence + option abo support |
| Kukasoko | plans FREE / PRO / BUSINESS |
| Agashop | produit panier + abo vendeur |
