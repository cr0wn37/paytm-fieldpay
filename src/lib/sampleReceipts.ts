import type {
  ImageEvidence,
  SampleReceiptType,
  Transaction,
  ExpenseCategory,
} from "./types";

import {
  createImageEvidence,
} from "./mediaUtils";

import {
  formatDate,
  formatTime,
  toRupees,
  toPaise,
} from "./utils";

import {
  calculateInclusiveGST,
} from "./taxEngine";

// ============================================================
// Sample Receipt Result
// ============================================================

export interface GeneratedSampleReceipt {
  image: ImageEvidence;

  voiceNote: string;

  sampleType: SampleReceiptType;
}

// ============================================================
// Canvas Helpers
// ============================================================

function createCanvas(
  width: number,
  height: number
) {
  const canvas = document.createElement("canvas");

  canvas.width = width;
  canvas.height = height;

  const context = canvas.getContext("2d");

  if (!context) {
    throw new Error(
      "Receipt generation is unavailable."
    );
  }

  return {
    canvas,
    context,
  };
}

function drawLine(
  context: CanvasRenderingContext2D,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color = "#CBD5E1",
  width = 2
) {
  context.beginPath();

  context.strokeStyle = color;

  context.lineWidth = width;

  context.moveTo(x1, y1);

  context.lineTo(x2, y2);

  context.stroke();
}

function drawText(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  size = 24,
  weight = 400,
  color = "#1E293B",
  align: CanvasTextAlign = "left"
) {
  context.font =
    `${weight} ${size}px Arial, sans-serif`;

  context.fillStyle = color;

  context.textAlign = align;

  context.fillText(text, x, y);
}

function getInvoiceNumber(
  transaction: Transaction
): string {
  return transaction.id
    .replace(/[^a-zA-Z0-9]/g, "")
    .slice(-8)
    .toUpperCase();
}

function formatInvoiceAmount(
  amount: number
): string {
  return amount.toLocaleString("en-IN", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

// ============================================================
// Category-specific receipt configuration
// ============================================================

interface ReceiptProfile {
  cleanTitle: string;
  cleanDescription: string;

  blurryTitle: string;
  blurryDescription: string;

  mismatchTitle: string;

  documentTitle: string;

  itemDescription: string;

  marathiTitle: string;
  marathiItem: string;
  marathiDetail: string;

  gstApplicable: boolean;

  voiceNote: (amount: number) => string;

  blurryVoiceNote: (amount: number) => string;
}

const RECEIPT_PROFILES: Record<
  ExpenseCategory,
  ReceiptProfile
> = {
  diesel: {
    cleanTitle: "Clean diesel receipt",

    cleanDescription:
      "Printed fuel bill with litres and rate",

    blurryTitle: "Faded diesel receipt",

    blurryDescription:
      "Low-contrast Marathi fuel slip",

    mismatchTitle: "Mismatched diesel receipt",

    documentTitle: "DIESEL SALES RECEIPT",

    itemDescription: "High Speed Diesel",

    marathiTitle: "डिझेल विक्री पावती",

    marathiItem: "गाडीमध्ये डिझेल भरले",

    marathiDetail: "डिझेल इंधन विक्री",

    gstApplicable: false,

    voiceNote: (amount) =>
      `Gaadi mein diesel bharwaya tha. ${amount} rupaye ka payment kiya.`,

    blurryVoiceNote: (amount) =>
      `Petrol pump pe diesel bharwaya. ${amount} rupaye diye. Bill ka print thoda halka hai.`,
  },

  tyres_spares: {
    cleanTitle: "Clean GST spare parts invoice",

    cleanDescription:
      "Printed tyre and spare parts invoice with 18% GST",

    blurryTitle: "Handwritten spare parts bill",

    blurryDescription:
      "Low-contrast Marathi tyre shop receipt",

    mismatchTitle:
      "Mismatched spare parts invoice",

    documentTitle: "TAX INVOICE",

    itemDescription: "Commercial vehicle spare parts",

    marathiTitle: "टायर व स्पेअर पार्ट्स",

    marathiItem: "गाडीचे सुटे भाग",

    marathiDetail: "टायर व स्पेअर पार्ट्स विक्री",

    gstApplicable: true,

    voiceNote: (amount) =>
      `Gaadi ke liye tyre aur spare parts kharide. ${amount} rupaye diye. GST bill mila hai.`,

    blurryVoiceNote: (amount) =>
      `Gaadi ke spare parts liye the. ${amount} rupaye diye. Dukandaar ne haath se bill likha hai.`,
  },

  repair: {
    cleanTitle: "Clean workshop invoice",

    cleanDescription:
      "Printed vehicle repair invoice with 18% GST",

    blurryTitle: "Blurry Marathi repair slip",

    blurryDescription:
      "Handwritten roadside garage receipt",

    mismatchTitle: "Mismatched repair bill",

    documentTitle: "WORKSHOP TAX INVOICE",

    itemDescription: "Vehicle repair and labour",

    marathiTitle: "वाहन दुरुस्ती केंद्र",

    marathiItem: "गाडीची दुरुस्ती",

    marathiDetail: "दुरुस्ती व मजुरी खर्च",

    gstApplicable: true,

    voiceNote: (amount) =>
      `Delivery ke time gaadi mein problem aayi thi. Workshop mein repair karwaya. ${amount} rupaye diye.`,

    blurryVoiceNote: (amount) =>
      `Raaste mein gaadi kharab ho gayi thi. Roadside mechanic se repair karwaya. ${amount} rupaye diye.`,
  },

  bhatta: {
    cleanTitle: "Clean restaurant bill",

    cleanDescription:
      "Printed driver meal receipt",

    blurryTitle: "Handwritten dhaba bill",

    blurryDescription:
      "Low-contrast Marathi meal receipt",

    mismatchTitle: "Mismatched meal receipt",

    documentTitle: "RESTAURANT BILL",

    itemDescription: "Driver meal and refreshments",

    marathiTitle: "भोजनालय पावती",

    marathiItem: "जेवण व नाश्ता",

    marathiDetail: "थाळी व पाण्याची बाटली",

    gstApplicable: false,

    voiceNote: (amount) =>
      `Delivery route pe khana khaya tha. Khane aur paani ke ${amount} rupaye diye.`,

    blurryVoiceNote: (amount) =>
      `Highway ke dhabe pe khana khaya. ${amount} rupaye diye. Haath se likhi hui receipt mili.`,
  },
};

// ============================================================
// Dynamic receipt mismatch
// ============================================================

export function getSampleMismatchAmount(
  transaction: Transaction
): number {
  const amount = transaction.amount;

  if (amount >= toPaise(1500)) {
    return toPaise(600);
  }

  if (amount >= toPaise(700)) {
    return toPaise(250);
  }

  if (amount >= toPaise(200)) {
    return toPaise(100);
  }

  return toPaise(60);
}

function getMismatchedReceiptAmount(
  transaction: Transaction
): number {
  const difference =
    getSampleMismatchAmount(transaction);

  if (transaction.amount > difference) {
    return transaction.amount - difference;
  }

  // Small payments must still produce
  // a positive receipt amount.

  return transaction.amount + difference;
}

// ============================================================
// Dynamic sample button metadata
// ============================================================

export function getSampleReceiptOptions(
  transaction: Transaction
) {
  const profile =
    RECEIPT_PROFILES[transaction.category];

  const difference = toRupees(
    getSampleMismatchAmount(transaction)
  );

  return [
    {
      id: "CLEAN_GST" as const,

      title: profile.cleanTitle,

      description:
        profile.cleanDescription,

      expected: "Expected Green",
    },

    {
      id: "BLURRY_MARATHI" as const,

      title: profile.blurryTitle,

      description:
        profile.blurryDescription,

      expected: "Expected Yellow",
    },

    {
      id: "AMOUNT_MISMATCH" as const,

      title: profile.mismatchTitle,

      description:
        `Receipt differs by ₹${difference.toLocaleString(
          "en-IN"
        )}`,

      expected: "Expected Red",
    },
  ];
}

// ============================================================
// Receipt rendering helpers
// ============================================================

function drawFittedText(
  context: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maximumWidth: number,
  size = 24,
  weight = 500,
  color = "#1E293B",
  align: CanvasTextAlign = "left"
) {
  let fontSize = size;

  const fontFamily =
    '"Nirmala UI", "Mangal", Arial, sans-serif';

  context.font =
    `${weight} ${fontSize}px ${fontFamily}`;

  while (
    context.measureText(text).width >
      maximumWidth &&
    fontSize > 16
  ) {
    fontSize -= 1;

    context.font =
      `${weight} ${fontSize}px ${fontFamily}`;
  }

  context.fillStyle = color;

  context.textAlign = align;

  context.fillText(
    text,
    x,
    y,
    maximumWidth
  );
}

function getMerchantName(
  transaction: Transaction
): string {
  return transaction.merchantName
    .trim()
    .replace(/\s+/g, " ")
    .slice(0, 100);
}

function getMerchantLocation(
  transaction: Transaction
): string {
  const city =
    transaction.merchantCity?.trim();

  return city
    ? `${city}, Maharashtra`
    : "Maharashtra";
}

function createGeneratedReceipt(
  canvas: HTMLCanvasElement,
  transaction: Transaction,
  type: SampleReceiptType,
  voiceNote: string
): GeneratedSampleReceipt {
  const invoiceNumber =
    getInvoiceNumber(transaction);

  return {
    image: createImageEvidence(
      canvas.toDataURL("image/png"),

      `fieldpay-${transaction.category}-${invoiceNumber}.png`
    ),

    voiceNote,

    sampleType: type,
  };
}

// ============================================================
// Diesel — Thermal fuel receipt
// ============================================================

function generateFuelReceipt(
  transaction: Transaction,
  receiptAmountPaise: number,
  type: SampleReceiptType
): GeneratedSampleReceipt {
  const { canvas, context } =
    createCanvas(680, 960);

  const amount = toRupees(
    receiptAmountPaise
  );

  const actualPayment = toRupees(
    transaction.amount
  );

  // Fixed illustrative fuel rate for demo receipts.

  const rate = 90;

  const litres = amount / rate;

  context.fillStyle = "#FBFAF6";

  context.fillRect(0, 0, 680, 960);

  context.strokeStyle = "#D6D3CC";

  context.lineWidth = 2;

  context.strokeRect(20, 20, 640, 920);

  drawFittedText(
    context,
    getMerchantName(transaction),
    340,
    85,
    570,
    37,
    700,
    "#171717",
    "center"
  );

  drawFittedText(
    context,
    getMerchantLocation(transaction),
    340,
    128,
    570,
    22,
    400,
    "#555555",
    "center"
  );

  drawText(
    context,
    "DIESEL SALES RECEIPT",
    340,
    190,
    26,
    700,
    "#222222",
    "center"
  );

  context.setLineDash([8, 6]);

  drawLine(
    context,
    50,
    225,
    630,
    225,
    "#777777"
  );

  const rows = [
    [
      "Receipt No.",
      getInvoiceNumber(transaction),
    ],
    [
      "Date",
      formatDate(transaction.transactionTime),
    ],
    [
      "Time",
      formatTime(transaction.transactionTime),
    ],
    ["Fuel type", "DIESEL"],
    ["Dispenser", "03"],
    ["Rate / litre", "INR 90.00"],
    ["Quantity", `${litres.toFixed(3)} L`],
  ];

  rows.forEach(([label, value], index) => {
    const y = 285 + index * 57;

    context.font =
      '25px "Courier New", monospace';

    context.fillStyle = "#272727";

    context.textAlign = "left";

    context.fillText(label, 55, y);

    context.textAlign = "right";

    context.fillText(
      value,
      625,
      y,
      325
    );
  });

  drawLine(
    context,
    50,
    675,
    630,
    675,
    "#777777"
  );

  context.setLineDash([]);

  drawText(
    context,
    "TOTAL",
    55,
    745,
    33,
    700
  );

  drawText(
    context,
    `INR ${formatInvoiceAmount(amount)}`,
    625,
    745,
    34,
    700,
    "#111111",
    "right"
  );

  drawText(
    context,
    "PAYMENT RECEIVED",
    340,
    805,
    23,
    600,
    "#333333",
    "center"
  );

  drawText(
    context,
    "Thank you. Drive safely.",
    340,
    855,
    21,
    400,
    "#555555",
    "center"
  );

  drawText(
    context,
    "DEMO DOCUMENT",
    340,
    910,
    16,
    500,
    "#777777",
    "center"
  );

  return createGeneratedReceipt(
    canvas,
    transaction,
    type,
    RECEIPT_PROFILES.diesel.voiceNote(
      actualPayment
    )
  );
}

// ============================================================
// Tyres and repairs — GST invoice
// ============================================================

function generateWorkshopInvoice(
  transaction: Transaction,
  receiptAmountPaise: number,
  type: SampleReceiptType
): GeneratedSampleReceipt {
  const { canvas, context } =
    createCanvas(850, 1100);

  const profile =
    RECEIPT_PROFILES[transaction.category];

  const amount = toRupees(
    receiptAmountPaise
  );

  const actualPayment = toRupees(
    transaction.amount
  );

  const gstPaise = calculateInclusiveGST(
    receiptAmountPaise,
    18
  );

  const cgstPaise = Math.floor(
    gstPaise / 2
  );

  const sgstPaise = gstPaise - cgstPaise;

  const taxableAmount = toRupees(
    receiptAmountPaise - gstPaise
  );

  // Illustrative GSTINs used only on demo documents.

  const gstin =
    transaction.category === "repair"
      ? "27BBFPS8912D1Z8"
      : "27AAACM3025E1Z2";

  const invoicePrefix =
    transaction.category === "repair"
      ? "WS"
      : "SP";

  context.fillStyle = "#FFFFFF";

  context.fillRect(0, 0, 850, 1100);

  context.strokeStyle = "#CBD5E1";

  context.lineWidth = 2;

  context.strokeRect(30, 30, 790, 1040);

  drawText(
    context,
    profile.documentTitle,
    425,
    83,
    25,
    700,
    "#475569",
    "center"
  );

  drawFittedText(
    context,
    getMerchantName(transaction),
    425,
    145,
    710,
    43,
    700,
    "#172554",
    "center"
  );

  drawFittedText(
    context,
    getMerchantLocation(transaction),
    425,
    190,
    700,
    23,
    400,
    "#334155",
    "center"
  );

  drawText(
    context,
    `GSTIN: ${gstin}`,
    425,
    245,
    26,
    700,
    "#0F172A",
    "center"
  );

  drawLine(context, 60, 278, 790, 278);

  drawText(
    context,
    `Invoice No: ${invoicePrefix}-${getInvoiceNumber(
      transaction
    )}`,
    65,
    327,
    23,
    600
  );

  drawText(
    context,
    formatDate(transaction.transactionTime),
    785,
    327,
    22,
    500,
    "#334155",
    "right"
  );

  drawText(
    context,
    formatTime(transaction.transactionTime),
    785,
    365,
    21,
    500,
    "#475569",
    "right"
  );

  drawText(
    context,
    "Customer: Shree Ganesh FMCG Distributors",
    65,
    410,
    23,
    500
  );

  drawText(
    context,
    "Customer GSTIN: 27AABCS4821K1Z5",
    65,
    447,
    22
  );

  context.fillStyle = "#F1F5F9";

  context.fillRect(55, 480, 740, 60);

  drawText(
    context,
    "Description",
    70,
    518,
    23,
    700
  );

  drawText(
    context,
    "Qty",
    550,
    518,
    23,
    700
  );

  drawText(
    context,
    "Amount",
    780,
    518,
    23,
    700,
    "#1E293B",
    "right"
  );

  const description =
    transaction.category === "tyres_spares"
      ? amount >= 2500
        ? "Commercial vehicle tyre"
        : "Vehicle spare parts"
      : profile.itemDescription;

  drawFittedText(
    context,
    description,
    70,
    590,
    450,
    24,
    500
  );

  drawText(
    context,
    "1",
    565,
    590,
    24
  );

  drawText(
    context,
    formatInvoiceAmount(taxableAmount),
    780,
    590,
    24,
    500,
    "#1E293B",
    "right"
  );

  drawLine(context, 60, 630, 790, 630);

  const rows = [
    {
      label: "Taxable value",
      amount: taxableAmount,
    },
    {
      label: "CGST (9%)",
      amount: toRupees(cgstPaise),
    },
    {
      label: "SGST (9%)",
      amount: toRupees(sgstPaise),
    },
    {
      label: "Total GST (18%)",
      amount: toRupees(gstPaise),
    },
  ];

  rows.forEach((row, index) => {
    const y = 680 + index * 43;

    drawText(
      context,
      row.label,
      335,
      y,
      23
    );

    drawText(
      context,
      formatInvoiceAmount(row.amount),
      780,
      y,
      23,
      500,
      "#1E293B",
      "right"
    );
  });

  drawLine(
    context,
    60,
    850,
    790,
    850,
    "#64748B"
  );

  drawText(
    context,
    "GRAND TOTAL",
    65,
    910,
    30,
    700
  );

  drawText(
    context,
    `INR ${formatInvoiceAmount(amount)}`,
    780,
    910,
    31,
    700,
    "#0F172A",
    "right"
  );

  drawText(
    context,
    "Payment received in full",
    65,
    965,
    21,
    500,
    "#166534"
  );

  drawText(
    context,
    "DEMO DOCUMENT - NOT FOR TAX FILING",
    425,
    1030,
    17,
    500,
    "#64748B",
    "center"
  );

  return createGeneratedReceipt(
    canvas,
    transaction,
    type,
    profile.voiceNote(actualPayment)
  );
}

// ============================================================
// Driver bhatta — Restaurant receipt
// ============================================================

function generateRestaurantReceipt(
  transaction: Transaction,
  receiptAmountPaise: number,
  type: SampleReceiptType
): GeneratedSampleReceipt {
  const { canvas, context } =
    createCanvas(660, 900);

  const amount = toRupees(
    receiptAmountPaise
  );

  const actualPayment = toRupees(
    transaction.amount
  );

  context.fillStyle = "#FFFEFA";

  context.fillRect(0, 0, 660, 900);

  context.strokeStyle = "#DEDAD0";

  context.lineWidth = 2;

  context.strokeRect(20, 20, 620, 860);

  drawFittedText(
    context,
    getMerchantName(transaction),
    330,
    82,
    545,
    37,
    700,
    "#292524",
    "center"
  );

  drawFittedText(
    context,
    getMerchantLocation(transaction),
    330,
    125,
    530,
    21,
    400,
    "#57534E",
    "center"
  );

  drawText(
    context,
    "RESTAURANT BILL",
    330,
    188,
    25,
    700,
    "#292524",
    "center"
  );

  context.setLineDash([6, 5]);

  drawLine(
    context,
    45,
    220,
    615,
    220,
    "#9C978D"
  );

  const details = [
    [
      "Bill No.",
      getInvoiceNumber(transaction),
    ],
    [
      "Date",
      formatDate(transaction.transactionTime),
    ],
    [
      "Time",
      formatTime(transaction.transactionTime),
    ],
  ];

  details.forEach(([label, value], index) => {
    const y = 270 + index * 44;

    drawText(
      context,
      label,
      50,
      y,
      22,
      500
    );

    drawText(
      context,
      value,
      610,
      y,
      22,
      500,
      "#292524",
      "right"
    );
  });

  drawLine(
    context,
    45,
    390,
    615,
    390,
    "#9C978D"
  );

  drawText(
    context,
    "ITEM",
    50,
    438,
    22,
    700
  );

  drawText(
    context,
    "AMOUNT",
    610,
    438,
    22,
    700,
    "#292524",
    "right"
  );

  const waterPaise =
    receiptAmountPaise >= toPaise(100)
      ? toPaise(20)
      : 0;

  const mealPaise =
    receiptAmountPaise - waterPaise;

  drawText(
    context,
    "Driver meal / Thali",
    50,
    499,
    24
  );

  drawText(
    context,
    formatInvoiceAmount(
      toRupees(mealPaise)
    ),
    610,
    499,
    24,
    500,
    "#292524",
    "right"
  );

  if (waterPaise > 0) {
    drawText(
      context,
      "Packaged water",
      50,
      545,
      24
    );

    drawText(
      context,
      formatInvoiceAmount(
        toRupees(waterPaise)
      ),
      610,
      545,
      24,
      500,
      "#292524",
      "right"
    );
  }

  drawLine(
    context,
    45,
    590,
    615,
    590,
    "#9C978D"
  );

  context.setLineDash([]);

  drawText(
    context,
    "TOTAL",
    50,
    660,
    31,
    700
  );

  drawText(
    context,
    `INR ${formatInvoiceAmount(amount)}`,
    610,
    660,
    31,
    700,
    "#171717",
    "right"
  );

  drawText(
    context,
    "Payment received",
    330,
    725,
    23,
    500,
    "#166534",
    "center"
  );

  drawText(
    context,
    "Thank you. Visit again.",
    330,
    785,
    21,
    400,
    "#57534E",
    "center"
  );

  drawText(
    context,
    "DEMO DOCUMENT",
    330,
    845,
    16,
    500,
    "#78716C",
    "center"
  );

  return createGeneratedReceipt(
    canvas,
    transaction,
    type,
    RECEIPT_PROFILES.bhatta.voiceNote(
      actualPayment
    )
  );
}

// ============================================================
// All categories — Faded Marathi receipt
// ============================================================

function generateMarathiSlip(
  transaction: Transaction
): GeneratedSampleReceipt {
  const { canvas, context } =
    createCanvas(800, 800);

  const profile =
    RECEIPT_PROFILES[transaction.category];

  const amount = toRupees(
    transaction.amount
  );

  context.fillStyle = "#E7E2D7";

  context.fillRect(0, 0, 800, 800);

  context.save();

  context.translate(400, 400);

  context.rotate(-0.026);

  context.translate(-400, -400);

  context.fillStyle = "#F5F0DA";

  context.fillRect(52, 42, 696, 710);

  context.strokeStyle = "#BEB7A5";

  context.lineWidth = 2;

  context.strokeRect(52, 42, 696, 710);

  for (let index = 0; index < 10; index++) {
    const y = 205 + index * 51;

    drawLine(
      context,
      75,
      y,
      725,
      y,
      "#C7CBD0",
      1
    );
  }

  context.save();

  context.filter = "blur(1.7px)";

  context.globalAlpha = 0.82;

  drawFittedText(
    context,
    getMerchantName(transaction),
    400,
    108,
    620,
    36,
    700,
    "#52617B",
    "center"
  );

  drawFittedText(
    context,
    profile.marathiTitle,
    400,
    161,
    620,
    29,
    600,
    "#52617B",
    "center"
  );

  drawFittedText(
    context,
    getMerchantLocation(transaction),
    100,
    248,
    590,
    24,
    400,
    "#66728A"
  );

  drawFittedText(
    context,
    profile.marathiItem,
    108,
    323,
    590,
    30,
    500,
    "#66728A"
  );

  drawFittedText(
    context,
    profile.marathiDetail,
    130,
    388,
    565,
    28,
    500,
    "#66728A"
  );

  if (transaction.category === "diesel") {
    drawText(
      context,
      `Diesel: ${(amount / 90).toFixed(3)} L`,
      110,
      445,
      25,
      500,
      "#66728A"
    );
  }

  drawFittedText(
    context,
    `एकूण रुपये ${formatInvoiceAmount(amount)}`,
    118,
    530,
    590,
    33,
    600,
    "#596881"
  );

  drawText(
    context,
    `No. ${getInvoiceNumber(transaction)}`,
    105,
    600,
    22,
    400,
    "#66728A"
  );

  drawText(
    context,
    `${formatDate(transaction.transactionTime)}  ${formatTime(
      transaction.transactionTime
    )}`,
    105,
    652,
    22,
    400,
    "#66728A"
  );

  context.restore();

  // Paper creases

  drawLine(
    context,
    365,
    43,
    415,
    751,
    "rgba(117,106,85,0.15)",
    7
  );

  drawLine(
    context,
    368,
    43,
    418,
    751,
    "rgba(255,255,255,0.55)",
    3
  );

  drawLine(
    context,
    53,
    366,
    748,
    420,
    "rgba(117,106,85,0.12)",
    8
  );

  drawLine(
    context,
    53,
    370,
    748,
    424,
    "rgba(255,255,255,0.45)",
    3
  );

  context.fillStyle =
    "rgba(255,255,255,0.16)";

  context.fillRect(52, 42, 696, 710);

  drawText(
    context,
    "DEMO SAMPLE",
    700,
    720,
    15,
    500,
    "#8B8474",
    "right"
  );

  context.restore();

  return createGeneratedReceipt(
    canvas,
    transaction,
    "BLURRY_MARATHI",
    profile.blurryVoiceNote(amount)
  );
}

// ============================================================
// Main sample receipt generator
// ============================================================

export function generateSampleReceipt(
  type: SampleReceiptType,
  transaction: Transaction
): GeneratedSampleReceipt {
  if (
    !Number.isSafeInteger(transaction.amount) ||
    transaction.amount <= 0
  ) {
    throw new Error(
      "A valid transaction amount is required."
    );
  }

  if (type === "BLURRY_MARATHI") {
    return generateMarathiSlip(transaction);
  }

  const receiptAmountPaise =
    type === "AMOUNT_MISMATCH"
      ? getMismatchedReceiptAmount(transaction)
      : transaction.amount;

  switch (transaction.category) {
    case "diesel":
      return generateFuelReceipt(
        transaction,
        receiptAmountPaise,
        type
      );

    case "tyres_spares":
    case "repair":
      return generateWorkshopInvoice(
        transaction,
        receiptAmountPaise,
        type
      );

    case "bhatta":
      return generateRestaurantReceipt(
        transaction,
        receiptAmountPaise,
        type
      );

    default:
      throw new Error(
        "Unsupported expense category."
      );
  }
}