import sharp from "sharp";

const BASE_URL =
  process.argv[2] || "http://localhost:3000";

const drivers = [
  { id: "DRV-001", name: "Amit Deshmukh" },
  { id: "DRV-002", name: "Suresh Patil" },
  { id: "DRV-003", name: "Ramesh Yadav" },
  { id: "DRV-004", name: "Vijay Shinde" },
  { id: "DRV-005", name: "Prakash Jadhav" },
];

// ============================================================
// API Performance Measurement
// ============================================================

async function testEndpoint(name, endpoint, body) {
  console.log("\n========================================");
  console.log(name);
  console.log("========================================");

  const start = performance.now();

  try {
    const response = await fetch(
      `${BASE_URL}${endpoint}`,
      {
        method: "POST",

        headers: {
          "Content-Type": "application/json",
        },

        body: JSON.stringify(body),

        signal: AbortSignal.timeout(125000),
      }
    );

    const seconds = (
      (performance.now() - start) / 1000
    ).toFixed(2);

    console.log("HTTP Status:", response.status);
    console.log("Response Time:", seconds, "seconds");

    const contentType =
      response.headers.get("content-type");

    if (!contentType?.includes("application/json")) {
      console.log("FAIL: Non-JSON response");

      return null;
    }

    const result = await response.json();

    if (!result.success) {
      console.log("FAIL:", result.error?.code);

      console.log("Message:", result.error?.message);

      return null;
    }

    console.log("Model:", result.data.modelUsed);

    console.log(
      "Performance:",
      Number(seconds) <= 5
        ? "FAST"
        : Number(seconds) <= 12
          ? "ACCEPTABLE"
          : "SLOW"
    );

    return result.data;
  } catch (error) {
    console.log("REQUEST FAILED:", error.message);

    return null;
  }
}

// ============================================================
// Test 1 — Hinglish Policy Compilation
// ============================================================

async function testPolicy() {
  const result = await testEndpoint(
    "TEST 1 — AI POLICY COMPILATION",

    "/api/compile-policy",

    {
      inputType: "TEXT",

      text:
        "Ramesh Yadav ka weekly budget 7000 karo, daily limit 4500 aur diesel 3800 rakho.",

      audio: null,

      consentGiven: true,

      drivers,
    }
  );

  if (!result) {
    return;
  }

  console.log("Target:", result.targetDriver);

  console.log("Changes:", result.changes);

  console.log("Summary:", result.summary);

  const correct =
    result.targetDriver === "DRV-003" &&
    result.changes.weeklyBudget === 700000 &&
    result.changes.dailySpendCap === 450000 &&
    result.changes.maxSingleDieselFill === 380000;

  console.log(
    "Extraction Accuracy:",
    correct ? "PASS" : "FAIL"
  );
}

// ============================================================
// Generate Real PNG Receipt
// ============================================================

async function createTestReceipt() {
  const svg = `
    <svg
      width="700"
      height="700"
      xmlns="http://www.w3.org/2000/svg"
    >
      <rect width="700" height="700" fill="white"/>

      <g
        font-family="Arial, sans-serif"
        fill="#111111"
      >
        <text
          x="350"
          y="80"
          font-size="36"
          font-weight="bold"
          text-anchor="middle"
        >
          HIGHWAY FUEL MART
        </text>

        <text
          x="350"
          y="130"
          font-size="24"
          text-anchor="middle"
        >
          Bhiwandi, Maharashtra
        </text>

        <text x="60" y="220" font-size="26">
          Receipt No: FM-58219
        </text>

        <text x="60" y="280" font-size="26">
          Product: DIESEL
        </text>

        <text x="60" y="340" font-size="26">
          Quantity: 15.56 Litres
        </text>

        <text x="60" y="400" font-size="26">
          Rate: INR 90.00 / Litre
        </text>

        <line
          x1="60"
          y1="450"
          x2="640"
          y2="450"
          stroke="black"
          stroke-width="2"
        />

        <text
          x="60"
          y="530"
          font-size="36"
          font-weight="bold"
        >
          TOTAL: INR 1400.00
        </text>

        <text
          x="350"
          y="630"
          font-size="18"
          text-anchor="middle"
          fill="#555555"
        >
          DEMO RECEIPT
        </text>
      </g>
    </svg>
  `;

  const buffer = await sharp(
    Buffer.from(svg)
  )
    .png()
    .toBuffer();

  return {
    dataUrl:
      `data:image/png;base64,${buffer.toString("base64")}`,

    mimeType: "image/png",

    fileName: "test-diesel-receipt.png",

    sizeBytes: buffer.length,
  };
}

// ============================================================
// Test 2 — Multimodal Expense Verification
// ============================================================

async function testVerification() {
  const receipt = await createTestReceipt();

  const timestamp = new Date().toISOString();

  const result = await testEndpoint(
    "TEST 2 — AI RECEIPT VERIFICATION",

    "/api/verify-expense",

    {
      proof: {
        transactionId: "TEST-AI-001",

        receipt,

        voiceAudio: null,

        voiceNoteText:
          "Highway pe diesel bharwaya aur 2000 rupaye diye.",

        odometerPhoto: null,

        odometerReading: null,

        consentGiven: true,

        consentGivenAt: timestamp,

        submittedAt: timestamp,
      },

      context: {
        transactionId: "TEST-AI-001",

        driverId: "DRV-003",

        merchantName: "Highway Fuel Mart",

        merchantCity: "Bhiwandi",

        walletDebitAmount: 200000,

        declaredCategory: "diesel",

        transactionTime: timestamp,

        previousReceiptHashes: [],

        tripContext: {
          vehicleId: "VEH-003",

          vehicleClass: "BOLERO_PICKUP",

          vehicleModel: "Bolero Pickup",

          route: "Thane – Bhiwandi – Vashi",

          distanceSinceLastFillKm: null,

          previousOdometerKm: null,

          expectedCostPerKm: 950,

          peerAverageCostPerKm: 935,

          recentFuelFillCount: 2,

          recentHighFillCount: 0,

          historicalDriftPercentage: 29.4,
        },
      },
    }
  );

  if (!result) {
    return;
  }

  console.log("Bucket:", result.bucket);

  console.log(
    "Extracted Amount:",
    result.extraction.extractedAmount
  );

  console.log(
    "Detected Category:",
    result.extraction.category
  );

  console.log(
    "Legibility:",
    result.extraction.legibilityScore
  );

  console.log(
    "Difference:",
    result.amountDifference / 100
  );

  console.log("Explanation:", result.summary);

  console.log(
    "AI Interpretation:",
    result.extraction.aiSummary
  );

  const correct =
    result.bucket === "RED" &&
    result.extraction.extractedAmount === 1400 &&
    result.amountDifference === 60000 &&
    result.taxAssessment.recoverableItc === 0;

  console.log(
    "Verification Accuracy:",
    correct ? "PASS" : "FAIL"
  );
}

// ============================================================
// Run Tests
// ============================================================

console.log("\nPAYTM FIELDPAY — LIVE AI TEST");
console.log("Server:", BASE_URL);

await testPolicy();

await testVerification();

console.log("\n========================================");
console.log("AI TEST COMPLETED");
console.log("========================================\n");