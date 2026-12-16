# Paytm FieldPay

### AI-Controlled Driver Expense Wallets for Merchant Delivery Fleets

**Let drivers pay. Let AI verify. Let owners stay in control.**

Built for the **Paytm Build for India AI Hackathon — Mumbai Edition**

| | |
|---|---|
| Team | DreamHacker |
| Developer | Ishan Parab |
| Problem Statement | PS2 — Wallet |
| Product Category | Merchant and Platform Wallets |
| Status | Functional Prototype |

---

## The Idea

Paytm helps merchants collect money. FieldPay helps them control how their staff spends it.

FieldPay is an AI-powered driver expense wallet designed as a proposed module inside Paytm for Business.

It enables merchants operating delivery fleets to allocate working capital, enforce spending policies, verify expense evidence and reconcile transactions through a single interface.

---

## The Problem

Small and medium-sized distributors operating 5–50 delivery vehicles frequently depend on cash advances, personal UPI transfers and handwritten receipts.

This creates recurring operational challenges:

- Limited visibility into driver expenses.
- Inflated fuel and roadside repair bills.
- Manual reconciliation of receipts and WhatsApp photographs.
- Unused cash advances accumulating with drivers.
- Delayed emergency expense approvals.
- Difficulty identifying gradual fuel spending anomalies.

FieldPay addresses these challenges through merchant-funded wallets, AI-assisted verification and programmable spending controls.

---

## Try the Demo in 60 Seconds

The application opens directly into a preconfigured merchant workspace without requiring authentication.

### 1. Create a spending policy

Open **Policies & Drivers** and enter:

> Ramesh Yadav ka weekly budget 6000, daily cap 4000, max diesel 3500, aur raat 11 ke baad sirf repair allow karo.

Compile the instruction, review or edit the suggested rules and apply them.

### 2. Make a driver payment

Select Ramesh Yadav in Driver Mobile.

- Enter a ₹3,000 diesel expense.
- Attempt payment using Wallet-on-UPI QR.
- Switch to the RuPay Prepaid Card.
- Complete the payment.

### 3. Verify an expense with AI

Open the Proofs tab and submit a receipt.

Three generated sample receipts are available for testing genuine AI interpretation.

| Sample | Suggested payment | Expected outcome |
|---|---:|---|
| Clean GST tyre invoice | ₹2,000 | Green |
| Blurry Marathi puncture slip | ₹850 | Yellow |
| ₹1,400 diesel receipt | ₹2,000 | Red |

Use the corresponding expense category for each sample. Reset the demo between scenarios if necessary.

AI interpretation may vary with the evidence.

### 4. Explore merchant intelligence

- Inspect flagged expenses in AI Audit & Triage.
- Review Van #3's fuel spending anomaly.
- Preview the Monday Smart Top-Up.
- Export the accounting ledger as CSV.

Use **Reset Demo** to restore the original fleet data.

---

## Core Features

### 1. AI Spending Policy Compiler

Owners can configure driver wallet policies using natural language or voice commands.

Supported languages include:

- English
- Hindi
- Hinglish
- Marathi

Supported policies include:

- Weekly wallet targets.
- Daily spending limits.
- Maximum individual diesel fills.
- Daily driver food allowances.
- Category restrictions.
- Night-time spending restrictions.
- Category-specific receipt requirements.

AI-generated policies remain editable before owner confirmation.

### 2. Smart Monday Top-Up

Each driver's weekly allocation represents a target wallet balance.

Existing wallet balances are considered before calculating the next funding requirement.

```text
Required top-up =
Maximum of zero and
(Weekly target − Existing balance − Applicable deductions)
```

The funding engine also checks wallet capacity, eligibility and available merchant funds.

#### Example fleet

| Driver | Weekly target | Existing balance | Top-up |
|---|---:|---:|---:|
| Amit Deshmukh | ₹5,500 | ₹3,850 | ₹1,650 |
| Suresh Patil | ₹6,500 | ₹4,620 | ₹1,880 |
| Ramesh Yadav | ₹6,500 | ₹5,100 | ₹1,400 |
| Vijay Shinde | ₹6,500 | ₹4,150 | ₹2,350 |
| Prakash Jadhav | ₹9,500 | ₹6,800 | ₹2,700 |
| **Total** | **₹34,500** | **₹24,520** | **₹9,980** |

The merchant avoids transferring an additional ₹24,520 unnecessarily.

### 3. Dual Payment Rails

The prototype demonstrates two payment methods operating against a shared wallet balance.

- Wallet-on-UPI QR.
- Contactless RuPay Prepaid Card.

A simulated merchant acceptance restriction demonstrates switching payment methods for transactions above ₹2,000.

### 4. Pay First, Prove Within 24 Hours

Drivers complete eligible payments immediately and submit supporting evidence within a 24-hour window.

Evidence can include:

- Printed invoices.
- Handwritten receipts.
- Voice explanations.
- Vernacular text explanations.
- Odometer photographs.
- Manual odometer readings.

An offline simulation allows drivers to queue evidence locally and synchronize it when connectivity returns.

### 5. AI Expense Verification

The verification pipeline independently interprets receipt evidence and compares extracted information against wallet transactions.

| Classification | Meaning | Owner action |
|---|---|---|
| 🟢 Green | Verified expense | Automatically cleared |
| 🟡 Yellow | Unclear or incomplete evidence | Grace pass or request clearer evidence |
| 🔴 Red | Material discrepancy or anomaly | Review, resolve or schedule an adjustment |

Generated sample receipts and uploaded receipts use the same live AI verification endpoint.

### 6. Emergency Wallet Unlock

Drivers can request a one-time exception when an eligible emergency expense exceeds a spending policy.

The owner can approve or decline the request.

Approved exceptions preserve the driver's permanent spending policy and cannot override insufficient wallet funds.

### 7. Fuel Drift Intelligence

The application analyzes historical fuel expenditure across comparable vehicles.

Fuel analytics include:

- Cost per kilometre.
- Vehicle-class comparisons.
- Historical spending patterns.
- Fuel quantity anomalies.
- Peer-relative spending drift.

The seeded fleet includes an intentionally elevated fuel expenditure pattern for Ramesh Yadav's Bolero Pickup.

### 8. GST and Accounting

The accounting dashboard includes:

- Expense classification.
- GSTIN format validation.
- Potential input tax credit estimates.
- Driver-wise expense breakdowns.
- Transaction resolution history.
- CSV export for accounting workflows.

Tax classifications are illustrative and require professional validation before production use.

---

## Why AI Is Essential

FieldPay addresses three problems that traditional prepaid wallet controls struggle to solve.

| Problem | AI capability |
|---|---|
| Owners communicate spending instructions in regional languages | Natural-language policy compilation |
| Roadside merchants issue inconsistent handwritten receipts | Multimodal document interpretation |
| Drivers explain expenses through informal voice notes | Speech transcription and contextual interpretation |

Removing AI would disable natural-language policy compilation and automated interpretation of unstructured expense evidence.

Payment execution, monetary calculations, spending limits and final verification decisions remain deterministic.

This separation keeps AI responsible for interpreting evidence while application code remains responsible for financial decisions.

---

## System Architecture

```mermaid
flowchart TD
    A[Merchant Owner] --> B[Voice or Text Instruction]
    B --> C[AI Policy Compiler]
    C --> D[Editable Policy Review]
    D --> E[Wallet Policy Engine]

    F[Driver Payment] --> E
    E --> G{Payment Allowed?}

    G -->|Yes| H[Wallet Debit]
    G -->|Eligible Exception| I[Emergency Approval]
    I --> E

    H --> J[Proof Pending]
    J --> K[Receipt and Voice Evidence]
    K --> L[AI Evidence Extraction]

    L --> M[Deterministic Verification Engine]

    M --> N[Green]
    M --> O[Yellow]
    M --> P[Red]

    N --> Q[Accounting Ledger]
    O --> R[Owner Review]
    P --> R
    R --> Q
```

---

## Technology Stack

| Layer | Technology |
|---|---|
| Framework | Next.js App Router |
| Language | TypeScript |
| Frontend | React |
| Styling | Tailwind CSS |
| Icons | Lucide React |
| Analytics | Recharts |
| AI Provider | OpenAI API |
| AI Model | GPT-5.4 Mini |
| Structured Outputs | Zod |
| Voice Capture | MediaRecorder API |
| Duplicate Detection | SHA-256 |
| State Management | React Context |
| Local Persistence | Browser Storage |
| Testing | Vitest |
| Deployment Target | Vercel |

---

## API Endpoints

### POST `/api/compile-policy`

Converts typed or spoken owner instructions into structured wallet policy changes.

The endpoint supports driver identification, multilingual instructions and validated financial limits.

### POST `/api/verify-expense`

Processes receipt photographs, driver explanations and optional odometer evidence.

The extracted evidence is passed to the deterministic verification engine for classification.

API credentials remain server-side.

---

## Verification and Financial Controls

The application implements:

- Integer paise-based financial calculations.
- Wallet balance checks.
- Daily and category-specific spending restrictions.
- Night-time restrictions.
- SHA-256 exact-image duplicate detection.
- Receipt amount mismatch detection.
- Fuel expenditure anomaly detection.
- GSTIN format validation.
- Duplicate batch funding prevention.
- Scheduled deduction carry-forward.
- One-time emergency approval handling.

---

## Privacy by Design

- Explicit consent for voice processing.
- No continuous background GPS tracking.
- Transaction-city context.
- Application-side audio buffer cleanup after transcription.
- Server-side AI API credentials.
- Local offline evidence queue.

The prototype demonstrates privacy-oriented design principles. Production deployment would require additional security, data retention, regulatory and consent assessments.

---

## Local Development

### Prerequisites

- Node.js 22.12+ or a compatible newer LTS release.
- npm.
- OpenAI API key with available credits.

### 1. Clone the repository

```bash
git clone https://github.com/cr0wn37/paytm-fieldpay.git
cd paytm-fieldpay
```

### 2. Install dependencies

```bash
npm ci
```

### 3. Configure environment variables

Create a `.env.local` file using `.env.example`.

```env
OPENAI_API_KEY=
OPENAI_POLICY_MODEL=gpt-5.4-mini
OPENAI_VERIFY_MODEL=gpt-5.4-mini
OPENAI_TRANSCRIBE_MODEL=gpt-transcribe
```

Supply your own OpenAI API key.

### 4. Start the application

```bash
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Testing

The prototype includes 94 automated tests covering wallet operations, spending policies, emergency approvals, funding calculations, receipt verification and fuel analytics.

Run the test suite:

```bash
npx vitest run
```

Run TypeScript validation:

```bash
npx tsc --noEmit
```

Run ESLint:

```bash
npm run lint
```

Create a production build:

```bash
npm run build
```

Test live AI endpoints with the development server running:

```bash
node scripts/test-ai.mjs
```

Live AI tests consume API credits.

---

## Demo Merchant

**Shree Ganesh FMCG Distributors**

Thane West, Maharashtra

| Driver | Vehicle | Route |
|---|---|---|
| Amit Deshmukh | Tata Ace Gold | Thane–Bhiwandi |
| Suresh Patil | Bolero Pickup | Thane–Vashi |
| Ramesh Yadav | Bolero Pickup | Thane–Bhiwandi–Vashi |
| Vijay Shinde | Bolero Pickup | Thane–Vashi |
| Prakash Jadhav | Eicher Pro 14ft | Bhiwandi–Pune |

The demonstration includes 30 days of synthetic fleet history and seeded expense records.

---

## Proposed Business Model

- ₹499 monthly merchant subscription for up to 10 drivers.
- Increased recurring wallet usage.
- Potential prepaid card commercial opportunities.
- Future consent-based working capital and fleet insurance integrations.

For a merchant spending ₹2,50,000 monthly, preventing approximately 0.2% of expense leakage would cover the proposed subscription.

---

## Prototype Scope

### Functional

- Live AI policy compilation.
- Live receipt image interpretation.
- Voice transcription integration.
- Wallet policy enforcement.
- Emergency approval workflow.
- Offline proof queue.
- Expense verification.
- Smart wallet funding calculations.
- Fuel drift analytics.
- CSV ledger export.

### Simulated

- Bank transfers and wallet issuance.
- UPI and RuPay payment processing.
- KYC verification.
- Merchant bank balances.
- Driver and fleet identities.
- Historical fleet records.

The prototype uses browser-local state to provide an immediate, login-free demonstration. Owner and driver views share the same browser session.

Real payment infrastructure, production authentication and persistent multi-user synchronization are outside the current prototype scope.

---

## Hackathon Submission

**Paytm Build for India AI Hackathon — Mumbai Edition**

**PS2 — Wallet**

Developed by **Ishan Parab**  
Team **DreamHacker**

This is an independent hackathon prototype proposing a potential Paytm for Business integration. It is not an official Paytm product.