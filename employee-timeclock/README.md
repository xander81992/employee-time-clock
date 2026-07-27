# Employee QR Time Clock

A website MVP for employee Time In / Time Out using one stationary QR code and a 4-digit employee code.

## Included

- Stationary QR code that opens a kiosk URL
- 4-digit employee code entry
- Time In and Time Out buttons
- Duplicate clock-in and invalid clock-out prevention
- Live admin KPI dashboard
- Employee setup and activation/deactivation
- Date-range attendance reporting
- Automatic shift-hour calculation
- Excel export with Shift Detail and Employee Summary sheets
- Firebase email/password admin login
- Firestore-backed attendance records
- Responsive phone, tablet, and desktop design

## Technology

- Next.js App Router
- Firebase Authentication
- Cloud Firestore
- Firebase Admin SDK
- Vercel deployment
- SheetJS (`xlsx`) for Excel export

## 1. Create the Firebase project

1. Create a Firebase project.
2. Add a Web App to the project and copy its web configuration.
3. Open **Authentication → Sign-in method** and enable **Email/Password**.
4. Create a Cloud Firestore database.
5. Publish the supplied `firestore.rules` rules.

The rules deny direct browser access to attendance data. The website uses secured server routes for attendance operations.

## 2. Create the first administrator

1. In Firebase Authentication, create an email/password user.
2. Copy that user's UID.
3. In Firestore, create this document:

```text
Collection: admins
Document ID: THE_FIREBASE_AUTH_UID
Fields:
  role: "admin"
```

## 3. Create a Firebase service account

In Firebase / Google Cloud project settings, create or download a service account key. You need:

- Project ID
- Client email
- Private key

Never commit the service account key to GitHub.

## 4. Configure environment variables

Copy `.env.example` to `.env.local` and fill in all values.

```bash
cp .env.example .env.local
```

For the private key, preserve escaped newline characters (`\\n`) as shown in the example.

Set `NEXT_PUBLIC_APP_URL` to:

```text
http://localhost:3000
```

During deployment, change it to the real Vercel website URL.

## 5. Run locally

```bash
npm install
npm run dev
```

Open:

- Time clock: `http://localhost:3000/kiosk/main`
- Admin login: `http://localhost:3000/admin/login`

## 6. Initial setup

1. Sign in to the admin dashboard.
2. Add each employee's name and unique 4-digit code.
3. Set a station name such as `Main Entrance` or `Warehouse Office`.
4. Print the QR code from the dashboard.
5. Post the printed QR code at the fixed clock-in location.

The initial version uses the employee's 4-digit number as both the employee identifier and kiosk code. The value is hashed before it is stored.

## 7. Deploy to Vercel

1. Push the folder to a GitHub repository.
2. Import that repository into Vercel.
3. Add every variable from `.env.example` in Vercel Project Settings → Environment Variables.
4. Set `NEXT_PUBLIC_APP_URL` to the deployed URL.
5. Redeploy after changing environment variables.

## Firestore collections

- `admins` — authorized dashboard administrators
- `employees` — employee identity, active state, and current open-shift reference
- `shifts` — time-in, time-out, station, status, and calculated duration

## Important production enhancements

Before payroll use, consider adding:

- Manager correction and approval workflow
- Break and lunch tracking
- Pay-period locking
- Rounding and overtime rules based on company policy
- Audit history for edited punches
- Shared-tablet kiosk mode
- Rate limiting / Firebase App Check
- Employee photo confirmation or badge scan

This MVP calculates elapsed hours but does not automatically apply overtime, unpaid breaks, payroll deductions, or jurisdiction-specific employment rules.
