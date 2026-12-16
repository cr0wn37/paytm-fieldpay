import type {
  ImageEvidence,
  SampleReceiptType,
  Transaction,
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
// Sample 1 — Clean GST Tyre Invoice
// ============================================================

function generateCleanGSTInvoice(
  transaction: Transaction
): GeneratedSampleReceipt {
  const { canvas, context } = createCanvas(
    850,
    1080
  );

  const amount = toRupees(transaction.amount);

  const gstPaise = calculateInclusiveGST(
    transaction.amount,
    18
  );

  const cgstPaise = Math.floor(gstPaise / 2);

  const sgstPaise = gstPaise - cgstPaise;

  const taxableAmount = toRupees(
    transaction.amount - gstPaise
  );

  context.fillStyle = "#FFFFFF";

  context.fillRect(0, 0, 850, 1080);

  context.strokeStyle = "#CBD5E1";

  context.lineWidth = 2;

  context.strokeRect(30, 30, 790, 1020);

  drawText(
    context,
    "SAMPLE TAX INVOICE",
    425,
    85,
    26,
    700,
    "#475569",
    "center"
  );

  drawText(
    context,
    "MRF TYRE ZONE",
    425,
    148,
    46,
    700,
    "#172554",
    "center"
  );

  drawText(
    context,
    "Ghodbunder Road, Thane West",
    425,
    190,
    23,
    400,
    "#334155",
    "center"
  );

  drawText(
    context,
    "Maharashtra - 400607",
    425,
    225,
    23,
    400,
    "#334155",
    "center"
  );

  drawText(
    context,
    "GSTIN: 27AAACM3025E1Z2",
    425,
    270,
    27,
    700,
    "#0F172A",
    "center"
  );

  drawLine(context, 60, 300, 790, 300);

  drawText(
    context,
    `Invoice No: THN-${getInvoiceNumber(
      transaction
    )}`,
    65,
    350,
    23,
    600
  );

  drawText(
    context,
    formatDate(transaction.transactionTime),
    785,
    350,
    23,
    500,
    "#334155",
    "right"
  );

  drawText(
    context,
    "Customer: Shree Ganesh FMCG Distributors",
    65,
    398,
    23,
    500
  );

  drawText(
    context,
    "Customer GSTIN: 27AABCS4821K1Z5",
    65,
    435,
    22
  );

  context.fillStyle = "#F1F5F9";

  context.fillRect(55, 470, 740, 60);

  drawText(
    context,
    "Description",
    70,
    508,
    23,
    700
  );

  drawText(
    context,
    "Qty",
    550,
    508,
    23,
    700
  );

  drawText(
    context,
    "Amount",
    780,
    508,
    23,
    700,
    "#1E293B",
    "right"
  );

  drawText(
    context,
    "Commercial Vehicle Tyre",
    70,
    585,
    24,
    500
  );

  drawText(
    context,
    "1",
    565,
    585,
    24
  );

  drawText(
    context,
    formatInvoiceAmount(taxableAmount),
    780,
    585,
    24,
    500,
    "#1E293B",
    "right"
  );

  drawLine(context, 60, 625, 790, 625);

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
    const y = 675 + index * 43;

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
    835,
    790,
    835,
    "#64748B"
  );

  drawText(
    context,
    "GRAND TOTAL",
    65,
    895,
    30,
    700
  );

  drawText(
    context,
    `INR ${formatInvoiceAmount(amount)}`,
    780,
    895,
    31,
    700,
    "#0F172A",
    "right"
  );

  drawText(
    context,
    "Payment received in full",
    65,
    958,
    21,
    500,
    "#166534"
  );

  drawText(
    context,
    "DEMO DOCUMENT - NOT FOR TAX FILING",
    425,
    1015,
    17,
    500,
    "#64748B",
    "center"
  );

  return {
    image: createImageEvidence(
      canvas.toDataURL("image/png"),
      `fieldpay-sample-gst-${getInvoiceNumber(
        transaction
      )}.png`
    ),

    voiceNote:
      `Thane mein gaadi ka tyre replace karwaya. ${amount} rupaye diye, GST bill bhi mila.`,

    sampleType: "CLEAN_GST",
  };
}

// ============================================================
// Sample 2 — Low-Contrast Marathi Puncture Slip
// ============================================================

function generateMarathiSlip(
  transaction: Transaction
): GeneratedSampleReceipt {
  const { canvas, context } = createCanvas(
    800,
    750
  );

  const amount = toRupees(transaction.amount);

  context.fillStyle = "#E7E2D7";

  context.fillRect(0, 0, 800, 750);

  context.save();

  context.translate(400, 375);

  context.rotate(-0.026);

  context.translate(-400, -375);

  context.fillStyle = "#F5F0DA";

  context.fillRect(52, 42, 696, 660);

  context.strokeStyle = "#BEB7A5";

  context.lineWidth = 2;

  context.strokeRect(52, 42, 696, 660);

  for (let index = 0; index < 9; index++) {
    const y = 205 + index * 52;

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

  context.textAlign = "center";

  context.fillStyle = "#52617B";

  context.font =
    'bold 38px "Nirmala UI", "Mangal", sans-serif';

  context.fillText(
    "बालाजी टायर पंचर",
    400,
    115
  );

  context.font =
    '26px "Nirmala UI", "Mangal", sans-serif';

  context.fillText(
    "भिवंडी बायपास रोड",
    400,
    158
  );

  context.textAlign = "left";

  context.fillStyle = "#66728A";

  context.font =
    'italic 29px "Nirmala UI", "Mangal", sans-serif';

  context.fillText(
    "गाडीचे मागचे टायर",
    105,
    278
  );

  context.fillText(
    "पंचर दुरुस्ती",
    135,
    345
  );

  context.fillText(
    "ट्यूब पॅच व मजुरी",
    115,
    410
  );

  context.font =
    'italic 32px "Nirmala UI", "Mangal", sans-serif';

  context.fillText(
    `एकूण रुपये ${formatInvoiceAmount(amount)}`,
    130,
    530
  );

  context.font = "italic 23px Arial";

  context.fillText(
    `No. ${getInvoiceNumber(transaction)}`,
    108,
    610
  );

  context.restore();

  // Simulated paper creases

  drawLine(
    context,
    365,
    43,
    415,
    701,
    "rgba(117,106,85,0.15)",
    7
  );

  drawLine(
    context,
    368,
    43,
    418,
    701,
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

  context.fillStyle = "rgba(255,255,255,0.16)";

  context.fillRect(52, 42, 696, 660);

  drawText(
    context,
    "DEMO SAMPLE",
    700,
    675,
    15,
    500,
    "#8B8474",
    "right"
  );

  context.restore();

  return {
    image: createImageEvidence(
      canvas.toDataURL("image/png"),
      `fieldpay-sample-marathi-${getInvoiceNumber(
        transaction
      )}.png`
    ),

    voiceNote:
      `Bhiwandi highway pe puncture hua tha, ${amount} diya. Rear tyre ka tube patch karwaya.`,

    sampleType: "BLURRY_MARATHI",
  };
}

// ============================================================
// Sample 3 — Mismatched Diesel Receipt
// ============================================================

function generateMismatchReceipt(
  transaction: Transaction
): GeneratedSampleReceipt {
  const { canvas, context } = createCanvas(
    680,
    920
  );

  const debitAmount = transaction.amount;

  const receiptAmount =
    debitAmount > toPaise(600)
      ? toRupees(debitAmount - toPaise(600))
      : toRupees(debitAmount + toPaise(600));

  const rate = 90;

  const litres = receiptAmount / rate;

  context.fillStyle = "#F8F7F2";

  context.fillRect(0, 0, 680, 920);

  context.strokeStyle = "#D6D3CC";

  context.strokeRect(20, 20, 640, 880);

  drawText(
    context,
    "HIGHWAY FUEL MART",
    340,
    90,
    37,
    700,
    "#222222",
    "center"
  );

  drawText(
    context,
    "Bhiwandi, Maharashtra",
    340,
    135,
    23,
    400,
    "#444444",
    "center"
  );

  drawText(
    context,
    "DIESEL SALES RECEIPT",
    340,
    190,
    24,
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
    ["Fuel", "DIESEL"],
    ["Nozzle", "03"],
    ["Rate / Litre", "INR 90.00"],
    ["Quantity", `${litres.toFixed(2)} L`],
  ];

  rows.forEach(([label, value], index) => {
    const y = 285 + index * 57;

    context.font = '25px "Courier New", monospace';

    context.fillStyle = "#272727";

    context.textAlign = "left";

    context.fillText(label, 55, y);

    context.textAlign = "right";

    context.fillText(value, 625, y);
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
    `INR ${formatInvoiceAmount(receiptAmount)}`,
    625,
    745,
    34,
    700,
    "#111111",
    "right"
  );

  drawText(
    context,
    "Thank you. Visit again.",
    340,
    815,
    22,
    400,
    "#444444",
    "center"
  );

  drawText(
    context,
    "DEMO DOCUMENT",
    340,
    865,
    17,
    500,
    "#777777",
    "center"
  );

  return {
    image: createImageEvidence(
      canvas.toDataURL("image/png"),
      `fieldpay-sample-fuel-${getInvoiceNumber(
        transaction
      )}.png`
    ),

    voiceNote:
      `Highway pe diesel bharwaya. ${toRupees(
        transaction.amount
      )} rupaye ka payment kiya.`,

    sampleType: "AMOUNT_MISMATCH",
  };
}

// ============================================================
// Main Sample Generator
// ============================================================

export function generateSampleReceipt(
  type: SampleReceiptType,
  transaction: Transaction
): GeneratedSampleReceipt {
  switch (type) {
    case "CLEAN_GST":
      return generateCleanGSTInvoice(transaction);

    case "BLURRY_MARATHI":
      return generateMarathiSlip(transaction);

    case "AMOUNT_MISMATCH":
      return generateMismatchReceipt(transaction);

    default:
      throw new Error("Unsupported receipt sample.");
  }
}