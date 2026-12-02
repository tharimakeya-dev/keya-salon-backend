# Keya Salon — Server (Express.js REST API)

Backend REST API for **Keya Salon**, a role-based salon appointment booking platform where customers explore salon services, request appointments, and pay for confirmed appointments via Stripe, while salon administrators manage services, appointments, customers, and verified payment transactions.

## Important Features

- **JWT Verification & Role Authorization:** Every protected route verifies Bearer JWTs via Express middleware (`verifyJWT`) and enforces server-side role checks (`requireRole`) plus real-time blocked-user rejection against MongoDB.
- **Salon Services Management:** Public browsing of active services with search by name, category filtering, and sorting by price; Admin CRUD with active/inactive toggling.
- **Appointment Booking & Conflict Prevention:** Prevents booking inactive services and blocks duplicate active appointments (`pending` or `confirmed`) for the same date and time slot.
- **Stripe Checkout & Verified Webhooks:** Creates Stripe Checkout sessions only for confirmed, unpaid customer appointments. Payment status (`paid`) and `transactions` records are updated **exclusively** after verifying the Stripe webhook signature (`POST /api/payments/webhook`).
- **ImgBB Image Hosting:** Server-side image upload endpoint (`POST /api/upload/image`) keeping the ImgBB API key secure.
- **User & Profile Management:** Customers and Admins can update permitted profile fields (`name`, `image`, `phone`) without modifying `role` or `isBlocked`; Admins can view and block/unblock registered customers.

## Technology Stack

- Node.js & Express.js
- MongoDB & Mongoose
- JSON Web Tokens (`jsonwebtoken`)
- Stripe SDK & Webhook Verification
- Multer & ImgBB API
- CORS & dotenv

## Installation Instructions

1. Clone this repository:
   ```bash
   git clone https://github.com/tharimakeya-dev/keya-salon-backend.git
   cd keya-salon-backend
   ```
2. Install dependencies:
   ```bash
   npm install
   ```
3. Copy `.env.example` to `.env` and fill in your credentials:
   ```bash
   cp .env.example .env
   ```

## Required Environment Variables

> Never commit `.env` or actual secret values to GitHub.

| Variable | Description |
| --- | --- |
| `PORT` | Port for the Express server (default `5000`) |
| `MONGODB_URI` | MongoDB connection string (shared with client) |
| `JWT_SECRET` | Shared secret used to verify JWTs issued for authenticated sessions |
| `CLIENT_URL` | Frontend origin URL(s) for CORS and Stripe Checkout redirects |
| `STRIPE_SECRET_KEY` | Stripe test/live secret key |
| `STRIPE_WEBHOOK_SECRET` | Stripe webhook signing secret (`whsec_...`) |
| `IMGBB_API_KEY` | ImgBB API key for uploading service and profile images |
| `ADMIN_NAME` | Initial admin display name (used by `npm run seed`) |
| `ADMIN_EMAIL` | Initial admin email (used by `npm run seed`) |
| `ADMIN_PASSWORD` | Initial admin password (used by `npm run seed`) |

## How to Run Locally

1. Seed the initial Admin account and sample active salon services:
   ```bash
   npm run seed
   ```
2. Start the development server:
   ```bash
   npm run dev
   ```
3. Forward Stripe webhooks locally using the Stripe CLI:
   ```bash
   stripe listen --forward-to localhost:5000/api/payments/webhook
   ```

## Project Links

- **Live Website:** https://keya-salon-frontend.vercel.app
- **Live Server API:** https://keya-salon-backend.vercel.app
- **Client Repository:** https://github.com/tharimakeya-dev/keya-salon-frontend
- **Server Repository:** https://github.com/tharimakeya-dev/keya-salon-backend
