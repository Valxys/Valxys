# Lyfe: Calorie Counter - Build Instructions

## Building APK/AAB Files

### Prerequisites

1. **Install EAS CLI:**
   ```bash
   npm install -g eas-cli
   ```

2. **Login to Expo:**
   ```bash
   eas login
   ```

3. **Configure your project:**
   - Update `app.json` with your own:
     - `owner`: Your Expo username
     - `extra.eas.projectId`: Your EAS project ID
   - Update `eas.json` if needed

### Building for Android

#### Build APK (for testing/sideloading):
```bash
cd /app/frontend
eas build --platform android --profile preview
```

#### Build AAB (for Google Play Store):
```bash
cd /app/frontend
eas build --platform android --profile production
```

### Building for iOS

#### Build for Simulator:
```bash
cd /app/frontend
eas build --platform ios --profile development
```

#### Build for App Store:
```bash
cd /app/frontend
eas build --platform ios --profile production
```

## Stripe Configuration

### Test Mode (Current Setup)
The app is currently configured with test/demo Stripe keys. To enable real payments:

1. **Get Stripe API Keys:**
   - Go to https://dashboard.stripe.com
   - Create an account if you don't have one
   - Navigate to Developers > API Keys
   - Copy your Publishable Key and Secret Key

2. **Update Backend `.env`:**
   ```
   STRIPE_SECRET_KEY=sk_live_your_actual_key
   STRIPE_PUBLISHABLE_KEY=pk_live_your_actual_key
   STRIPE_WEBHOOK_SECRET=whsec_your_webhook_secret
   ```

3. **Set up Stripe Products:**
   - Create two products in Stripe Dashboard:
     - Monthly: $9.99/month with 7-day trial
     - Yearly: $79.99/year with 7-day trial

### Subscription Plans

| Plan | Price | Trial | Features |
|------|-------|-------|----------|
| Monthly | $9.99/month | 7 days | Full premium access |
| Yearly | $79.99/year | 7 days | Full premium + Save $40 |

### Premium Features
- Unlimited AI meal scans
- Unlimited AI chat queries
- Personalized meal plans
- Custom workout routines
- Detailed nutrition analysis
- Unlimited progress photos
- Ad-free experience
- Priority support (Yearly)

## Environment Variables

### Backend (`/app/backend/.env`)
```
MONGO_URL="mongodb://localhost:27017"
DB_NAME="lyfe_database"
EMERGENT_LLM_KEY=your_emergent_key
STRIPE_SECRET_KEY=sk_test_or_live_key
STRIPE_PUBLISHABLE_KEY=pk_test_or_live_key
STRIPE_WEBHOOK_SECRET=whsec_your_secret
```

### Frontend (`/app/frontend/.env`)
```
EXPO_PUBLIC_BACKEND_URL=https://your-backend-url.com
```

## API Endpoints

### Subscription Endpoints
- `GET /api/subscription/plans` - Get available plans
- `POST /api/subscription/create` - Create new subscription
- `GET /api/subscription/{user_id}` - Get user's subscription
- `POST /api/subscription/{id}/cancel` - Cancel subscription
- `POST /api/subscription/{id}/upgrade` - Upgrade to yearly

## Deployment Checklist

- [ ] Update Stripe keys to production
- [ ] Update backend URL in frontend .env
- [ ] Test payment flow in Stripe test mode
- [ ] Build APK/AAB
- [ ] Test on real devices
- [ ] Submit to app stores

## Support
For issues, contact: support@lyfeapp.com
