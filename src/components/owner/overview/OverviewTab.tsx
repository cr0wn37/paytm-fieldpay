"use client";

import {
  useState,
  useLayoutEffect,
} from "react";

import {
  isDriverOperational,
} from "../../../lib/driverLifecycleEngine";

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
} from "recharts";

import {
  ArrowRight,
  ArrowUpRight,
  CheckCircle2,
  AlertTriangle,
  Landmark,
  ShieldCheck,
  CalendarDays,
  TrendingUp,
  Fuel,
  Truck,
  CircleAlert,
  Clock3,
  Check,
  X,
  Pencil,
} from "lucide-react";

import {
  useFieldPay,
  useFuelAnalytics,
  useFundingSummary,
  useEmergencyRequests,
} from "../../../hooks/useFieldPay";

import {
  formatCurrency,
  formatPercentage,
  formatDate,
  formatTime,
  toRupees,
  cn,
} from "../../../lib/utils";

import {
  CATEGORY_LABELS,
} from "../../../lib/constants";

import {
  selectSubscriptionROI,
} from "../../../lib/selectors";

import { Button } from "../../ui/Button";

import { Badge } from "../../ui/Badge";

import { Modal } from "../../ui/Modal";

import {
  reviewMondayTopUps,
  mondayReviewKey,
  parseMondayAmount,
} from "../../../lib/fundingEngine";

// ============================================================
// Fuel Intelligence
// ============================================================

function FuelDriftChart() {
  const {
    state,
    setOwnerTab,
    selectDriver,
  } = useFieldPay();

 const {
  vehicles: allVehicleAnalytics,
} = useFuelAnalytics();

const vehicles = allVehicleAnalytics.filter(
  (vehicle) =>
    vehicle.totalDistanceKm > 0 &&
    vehicle.totalDieselSpend > 0 &&
    vehicle.status !== "INSUFFICIENT_DATA"
);

const flagged = vehicles.filter(
  (vehicle) =>
    vehicle.status === "FLAGGED"
);

const vehiclesAwaitingHistory =
  state.vehicles.filter(
    (vehicle) =>
      vehicle.isActive &&
      !vehicles.some(
        (item) =>
          item.vehicleId === vehicle.id
      )
  ).length;

  const [unit, setUnit] = useState<
    "perKm" | "per100Km"
  >("perKm");

  const [detailsOpen, setDetailsOpen] =
    useState(false);

  const highlightedVehicle = [...flagged].sort(
    (first, second) =>
      (second.driftPercentage ?? 0) -
      (first.driftPercentage ?? 0)
  )[0];

  const highlightedDriver = state.drivers.find(
    (driver) =>
      driver.id === highlightedVehicle?.driverId
  );

  const chartData = vehicles.map((vehicle) => {
    const assignedDriver = state.drivers.find(
  (driver) =>
    driver.id === vehicle.driverId
);

const driverName =
  assignedDriver?.name ??
  `Van ${vehicle.fleetNumber}`;

const firstName =
  driverName.trim().split(/\s+/)[0];

const registrationSuffix =
  vehicle.vehicleNumber.slice(-4);

    const actual =
      unit === "perKm"
        ? toRupees(vehicle.averageCostPerKm)
        : toRupees(vehicle.averageCostPer100Km);

    const baseline = toRupees(
      vehicle.peerAverageCostPerKm ??
        vehicle.baselineCostPerKm
    );

    const expected =
      unit === "perKm"
        ? baseline
        : Number((baseline * 100).toFixed(2));

    return {
      name: `${firstName} · ${registrationSuffix}`,

      driverName,

      firstName,

      registrationSuffix,

      fleetNumber: vehicle.fleetNumber,

      normal:
        vehicle.status === "FLAGGED"
          ? null
          : actual,

      flagged:
        vehicle.status === "FLAGGED"
          ? actual
          : null,

      expected,

      model: vehicle.vehicleModel,

      vehicleNumber: vehicle.vehicleNumber,
    };
  });

  return (
    <>
      <section id="fieldpay-fuel-chart" className="fieldpay-card overflow-hidden">
        <div className="flex flex-wrap items-start justify-between gap-4 px-5 pt-5 sm:px-6 sm:pt-6">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-[16px] font-semibold tracking-[-0.025em] text-ink">
                Fleet fuel efficiency
              </h2>

              <Badge
                variant="neutral"
                size="sm"
              >
                Last 30 days
              </Badge>
            </div>

            <p className="mt-1 text-[13px] leading-5 text-ink-muted">
              Actual diesel costs compared with
              similar vehicles and route baselines.
            </p>
          </div>

          <div className="inline-flex rounded-lg bg-slate-100 p-1">
            {[
              {
                id: "perKm",
                label: "₹ / km",
              },
              {
                id: "per100Km",
                label: "₹ / 100 km",
              },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() =>
                  setUnit(
                    item.id as "perKm" | "per100Km"
                  )
                }
                className={cn(
                  "rounded-md px-3 py-1.5",

                  "text-xs font-medium",

                  "transition-colors",

                  unit === item.id
                    ? "bg-white text-paytm-navy shadow-sm"
                    : "text-ink-muted hover:text-ink"
                )}
              >
                {item.label}
              </button>
            ))}
          </div>
        </div>

        {/* Chart Legend */}

        <div className="mt-5 flex flex-wrap items-center gap-x-5 gap-y-2 px-5 sm:px-6">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-[3px] bg-[#00BAF2]" />

            <span className="text-xs text-ink-muted">
              Actual spend
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-[3px] bg-[#CBD5E1]" />

            <span className="text-xs text-ink-muted">
              Expected spend
            </span>
          </div>

          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-[3px] bg-[#F43F5E]" />

            <span className="text-xs text-ink-muted">
              Review recommended
            </span>
          </div>
        </div>

        {/* Recharts Bar Chart */}

        {vehicles.length === 0 && (
          <div className="mx-5 my-5 flex min-h-[220px] flex-col items-center justify-center rounded-xl border border-dashed border-slate-200 bg-slate-50 px-5 text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-white text-paytm-navy shadow-sm">
              <Fuel size={22} />
            </div>

            <h3 className="mt-4 text-sm font-semibold text-ink">
              Building fuel history
            </h3>

            <p className="mt-1.5 max-w-sm text-xs leading-5 text-ink-muted">
              Fuel comparisons will appear once
              sufficient trip and diesel expense
              data is available.
            </p>
          </div>
        )}

        <div
          className={cn(
            "fieldpay-scroll mt-5 w-full overflow-x-auto px-2 sm:px-4",

            vehicles.length === 0 && "hidden"
          )}
        >
          <div
            className="h-[260px] w-full"
            style={{
              minWidth: Math.max(
                520,
                chartData.length * 120
              ),
            }}
          >
          <ResponsiveContainer
            width="100%"
            height="100%"
            minWidth={0}
          >
            <BarChart
              data={chartData}
              barGap={5}
              barCategoryGap="30%"
              margin={{
                top: 10,
                right: 12,
                left: 0,
                bottom: 8,
              }}
            >
              <CartesianGrid
                vertical={false}
                stroke="#E8EDF3"
                strokeDasharray="4 4"
              />

              <XAxis
                dataKey="name"
                axisLine={false}
                tickLine={false}
                interval={0}
                tickMargin={12}
                height={42}
                tick={{
                  fill: "#475569",
                  fontSize: 12,
                  fontWeight: 500,
                }}
              />

              <YAxis
                axisLine={false}
                tickLine={false}
                width={unit === "perKm" ? 42 : 58}
                tickMargin={8}
                tickFormatter={(value) =>
                  `₹${value}`
                }
                tick={{
                  fill: "#94A3B8",
                  fontSize: 11,
                }}
              />

              <Tooltip
                cursor={{
                  fill: "#F1F5F9",
                  opacity: 0.6,
                }}
                content={({ active, payload, label }) => {
                  if (!active || !payload?.length) {
                    return null;
                  }

                  const data = payload[0]?.payload;

                  if (!data) {
                    return null;
                  }

                  const expected = Number(
                    data.expected ?? 0
                  );

                  const actual =
                    Number(data.normal ?? 0) +
                    Number(data.flagged ?? 0);

                  const isFlagged =
                    Number(data.flagged ?? 0) > 0;

                  const variance =
                    expected > 0
                      ? ((actual - expected) / expected) * 100
                      : null;

                  const difference = actual - expected;

                  const unitLabel =
                    unit === "perKm" ? "/km" : "/100 km";

                  return (
                    <div
                      style={{
                        backgroundColor: "#FFFFFF",
                        border: "1px solid #E2E8F0",
                        borderRadius: 14,
                        padding: "16px 18px",
                        minWidth: 220,
                        boxShadow:
                          "0 8px 28px rgba(15,23,42,0.10)",
                      }}
                    >
                      {/* Driver and Vehicle Header */}

                    <div className="mb-3 border-b border-slate-100 pb-3">
                      <div className="flex items-center justify-between gap-4">
                        <span className="text-sm font-semibold text-[#0F172A]">
                          {data.driverName ?? label}
                        </span>

                        {isFlagged && (
                          <span className="rounded-md bg-rose-50 px-2 py-1 text-[10px] font-medium text-rose-700">
                            Review
                          </span>
                        )}
                      </div>

                      <div className="mt-1.5 flex items-center gap-1.5">
                        <Truck
                          size={13}
                          className="shrink-0 text-slate-400"
                        />

                        <span className="text-[11px] text-[#64748B]">
                          {data.vehicleNumber}
                          {" · "}
                          {data.model}
                        </span>
                      </div>
                    </div>

                      {/* Expected Spend */}

                      <div className="mb-2.5 flex items-center justify-between gap-6">
                        <div className="flex items-center gap-2">
                          <span className="h-2.5 w-2.5 rounded-[3px] bg-[#CBD5E1]" />

                          <span className="text-xs font-medium text-[#334155]">
                            Expected spend
                          </span>
                        </div>

                        <span className="amount text-[13px] font-semibold text-[#334155]">
                          ₹{expected.toFixed(2)}
                        </span>
                      </div>

                      {/* Actual Spend */}

                      <div className="flex items-center justify-between gap-6">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 rounded-[3px]"
                            style={{
                              backgroundColor: isFlagged
                                ? "#F43F5E"
                                : "#00BAF2",
                            }}
                          />

                          <span className="text-xs font-medium text-[#334155]">
                            Actual spend
                          </span>
                        </div>

                        <span
                          className="amount text-[13px] font-semibold"
                          style={{
                            color: isFlagged
                              ? "#E11D48"
                              : "#0369A1",
                          }}
                        >
                          ₹{actual.toFixed(2)}
                        </span>
                      </div>

                      {/* Percentage Variance */}

                      <div className="mt-3 border-t border-slate-100 pt-3">
                        <div className="flex items-center justify-between gap-5">
                          <span className="text-xs font-medium text-[#475569]">
                            Variance
                          </span>

                          <span
                            className={cn(
                              "amount rounded-md px-2 py-1 text-xs font-semibold",

                              variance === null
                                ? "bg-slate-100 text-slate-600"
                                : isFlagged
                                  ? "bg-rose-50 text-rose-700"
                                  : variance > 0
                                    ? "bg-amber-50 text-amber-700"
                                    : variance < 0
                                      ? "bg-emerald-50 text-emerald-700"
                                      : "bg-slate-100 text-slate-600"
                            )}
                          >
                            {variance === null
                              ? "N/A"
                              : `${variance > 0 ? "+" : ""}${variance.toFixed(1)}%`}
                          </span>
                        </div>

                        {variance !== null && (
                          <p className="mt-2 text-[11px] leading-4 text-[#64748B]">
                            {Math.abs(difference) < 0.005
                              ? "Matches expected spend"
                              : `₹${Math.abs(difference).toFixed(2)}${unitLabel} ${
                                  difference > 0
                                    ? "above"
                                    : "below"
                                } expected`}
                          </p>
                        )}
                      </div>
                    </div>
                  );
                }}
              />

              <Bar
                dataKey="expected"
                name="Expected spend"
                fill="#CBD5E1"
                radius={[5, 5, 0, 0]}
                maxBarSize={34}
                animationDuration={450}
              />

              <Bar
                dataKey="normal"
                name="Actual spend"
                fill="#00BAF2"
                stackId="actual"
                radius={[5, 5, 0, 0]}
                maxBarSize={34}
                animationDuration={500}
              />

              <Bar
                dataKey="flagged"
                name="Flagged spend"
                fill="#F43F5E"
                stackId="actual"
                radius={[5, 5, 0, 0]}
                maxBarSize={34}
                animationDuration={500}
              />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>

        {vehiclesAwaitingHistory > 0 &&
          vehicles.length > 0 && (
            <div className="mx-5 mb-4 flex items-start gap-2 rounded-lg bg-slate-50 px-3 py-2.5 sm:mx-6">
              <Clock3
                size={14}
                className="mt-0.5 shrink-0 text-slate-500"
              />

              <p className="text-xs leading-5 text-ink-muted">
                {vehiclesAwaitingHistory}
                {" "}
                {vehiclesAwaitingHistory === 1
                  ? "vehicle is"
                  : "vehicles are"}
                {" "}awaiting sufficient trip history
                for fuel comparison.
              </p>
            </div>
          )}

        {/* Fuel Drift Callout */}

        {highlightedVehicle && (
          <div className="mx-5 mb-5 rounded-xl border border-rose-100 bg-[#FFF7F8] p-4 sm:mx-6 sm:mb-6">
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-start gap-3">
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-rose-100 text-rose-600">
                  <TrendingUp
                    size={18}
                    strokeWidth={1.9}
                  />
                </div>

                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="text-[13px] font-semibold text-ink">
                      {highlightedDriver?.name}
                      {" · "}
                      {highlightedVehicle.vehicleNumber}
                    </p>

                    <Badge
                      variant="danger"
                      size="sm"
                    >
                      {formatPercentage(
                        highlightedVehicle.driftPercentage ??
                          0,
                        1,
                        true
                      )}{" "}
                      fuel drift
                    </Badge>
                  </div>

                  <p className="mt-1 text-xs leading-5 text-ink-secondary">
                    {formatCurrency(
                      highlightedVehicle.averageCostPerKm,
                      true
                    )}
                    /km compared with{" "}
                    {formatCurrency(
                      highlightedVehicle.peerAverageCostPerKm ??
                        highlightedVehicle.baselineCostPerKm,
                      true
                    )}
                    /km for comparable vehicles.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => setDetailsOpen(true)}
                className="flex shrink-0 items-center gap-1.5 text-xs font-semibold text-rose-700 hover:underline"
              >
                Investigate

                <ArrowRight size={14} />
              </button>
            </div>
          </div>
        )}

        {!highlightedVehicle && (
          <div className="mx-6 mb-6 flex items-center gap-2 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-700">
            <CheckCircle2 size={17} />

            No abnormal fuel spending detected.
          </div>
        )}
      </section>

      {/* Investigation Modal */}

      {highlightedVehicle && (
        <Modal
          open={detailsOpen}
          onClose={() => setDetailsOpen(false)}
          title="Fuel drift investigation"
          description={`${highlightedDriver?.name} · ${highlightedVehicle.vehicleNumber}`}
          icon={<Fuel size={20} />}
          size="lg"
          footer={
            <>
              <Button
                variant="outline"
                onClick={() => setDetailsOpen(false)}
              >
                Close
              </Button>

              <Button
                rightIcon={<ArrowUpRight size={15} />}
                onClick={() => {
                  selectDriver(
                    highlightedVehicle.driverId
                  );

                  setDetailsOpen(false);

                  setOwnerTab("audit");
                }}
              >
                Open AI Audit
              </Button>
            </>
          }
        >
          <div className="space-y-5">
            <div className="rounded-xl border border-rose-100 bg-rose-50/70 p-4">
              <div className="flex items-center gap-2">
                <AlertTriangle
                  size={17}
                  className="text-rose-600"
                />

                <p className="text-sm font-semibold text-rose-700">
                  {formatPercentage(
                    highlightedVehicle.driftPercentage ??
                      0,
                    1,
                    true
                  )}{" "}
                  above peer vehicles
                </p>
              </div>

              <p className="mt-2 text-[13px] leading-6 text-ink-secondary">
                {highlightedVehicle.explanation}
              </p>
            </div>

            <div className="grid grid-cols-2 gap-3">
              {[
                {
                  label: "Total distance",

                  value:
                    `${highlightedVehicle.totalDistanceKm.toLocaleString(
                      "en-IN"
                    )} km`,
                },
                {
                  label: "Diesel expenditure",

                  value: formatCurrency(
                    highlightedVehicle.totalDieselSpend
                  ),
                },
                {
                  label: "Actual fuel cost",

                  value:
                    `${formatCurrency(
                      highlightedVehicle.averageCostPerKm,
                      true
                    )}/km`,
                },
                {
                  label: "Peer fuel cost",

                  value:
                    `${formatCurrency(
                      highlightedVehicle.peerAverageCostPerKm ??
                        highlightedVehicle.baselineCostPerKm,
                      true
                    )}/km`,
                },
              ].map((metric) => (
                <div
                  key={metric.label}
                  className="rounded-xl border border-line p-4"
                >
                  <p className="text-xs text-ink-muted">
                    {metric.label}
                  </p>

                  <p className="amount mt-2 text-xl font-semibold text-ink">
                    {metric.value}
                  </p>
                </div>
              ))}
            </div>

            <div>
              <h3 className="mb-3 text-sm font-semibold text-ink">
                Comparable vehicles
              </h3>

              <div className="divide-y divide-line rounded-xl border border-line">
                {vehicles
                  .filter(
                    (vehicle) =>
                      vehicle.vehicleModel ===
                      highlightedVehicle.vehicleModel
                  )
                  .map((vehicle) => {
                    const driver = state.drivers.find(
                      (item) =>
                        item.id === vehicle.driverId
                    );

                    return (
                      <div
                        key={vehicle.vehicleId}
                        className="flex items-center justify-between gap-3 p-3.5"
                      >
                        <div>
                          <p className="text-[13px] font-medium text-ink">
                            {driver?.name}
                          </p>

                          <p className="mt-0.5 text-xs text-ink-muted">
                            {vehicle.vehicleNumber}
                          </p>
                        </div>

                        <span
                          className={cn(
                            "amount text-sm font-semibold",

                            vehicle.status === "FLAGGED"
                              ? "text-rose-600"
                              : "text-ink"
                          )}
                        >
                          {formatCurrency(
                            vehicle.averageCostPerKm,
                            true
                          )}
                          /km
                        </span>
                      </div>
                    );
                  })}
              </div>
            </div>

            <div className="rounded-xl bg-slate-50 p-4">
              <p className="text-[13px] font-semibold text-ink">
                Recommended checks
              </p>

              <ul className="mt-2 list-disc space-y-1.5 pl-4 text-[13px] leading-5 text-ink-secondary">
                <li>
                  Review recent diesel receipts and
                  odometer readings.
                </li>

                <li>
                  Check whether routes or delivery loads
                  have changed.
                </li>

                <li>
                  Inspect the vehicle for maintenance
                  issues before taking action.
                </li>
              </ul>
            </div>

            <p className="text-xs leading-5 text-ink-muted">
              Fuel drift identifies unusual spending.
              It does not establish driver misconduct.
            </p>
          </div>
        </Modal>
      )}
    </>
  );
}

// ============================================================
// Emergency Requests
// ============================================================

function EmergencyRequests() {
  const {
    state,
    resolveEmergency,
    showToast,
  } = useFieldPay();

  const { pending } = useEmergencyRequests();

  if (pending.length === 0) {
    return null;
  }

  function handleDecision(
    requestId: string,
    decision: "APPROVED" | "DECLINED"
  ) {
    const result = resolveEmergency(
      requestId,
      decision
    );

    if (!result.success) {
      showToast(
        "ERROR",
        "Unable to resolve request",
        result.message
      );
    }
  }

  return (
    <section className="overflow-hidden rounded-2xl border border-amber-200 bg-white">
      <div className="flex items-center justify-between border-b border-amber-100 bg-amber-50/70 px-5 py-4">
        <div className="flex items-center gap-2.5">
          <CircleAlert
            size={19}
            className="text-amber-600"
          />

          <h2 className="text-sm font-semibold text-ink">
            Emergency unlock requests
          </h2>
        </div>

        <Badge variant="warning">
          {pending.length} pending
        </Badge>
      </div>

      <div className="divide-y divide-line">
        {pending.map((request) => {
          const driver = state.drivers.find(
            (item) => item.id === request.driverId
          );

          const vehicle = state.vehicles.find(
            (item) => item.id === request.vehicleId
          );

          const payment = request.paymentRequest;

          return (
            <div
              key={request.id}
              className="p-5"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-ink">
                    {driver?.name}
                  </h3>

                  <div className="mt-1 flex items-center gap-2 text-xs text-ink-muted">
                    <Truck size={13} />

                    {vehicle?.vehicleNumber}

                    <span>·</span>

                    <Clock3 size={12} />

                    {formatTime(
                      request.requestedAt
                    )}
                  </div>
                </div>

                <div className="text-right">
                  <p className="amount text-xl font-semibold text-ink">
                    {formatCurrency(payment.amount)}
                  </p>

                  <p className="text-xs text-ink-muted">
                    {CATEGORY_LABELS[payment.category]}
                  </p>
                </div>
              </div>

              <div className="my-4 rounded-xl bg-slate-50 p-3.5">
                <p className="text-xs font-medium text-ink-muted">
                  Driver&apos;s reason
                </p>

                <p className="mt-1 text-[13px] leading-5 text-ink">
                  {request.reason}
                </p>

                <p className="mt-2 text-xs text-ink-muted">
                  {payment.merchantName}
                  {" · "}
                  {payment.merchantCity}
                </p>
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2">
                <Button
                  size="sm"
                  variant="outline"
                  leftIcon={<X size={15} />}
                  onClick={() =>
                    handleDecision(
                      request.id,
                      "DECLINED"
                    )
                  }
                >
                  Decline
                </Button>

                <Button
                  size="sm"
                  leftIcon={<Check size={15} />}
                  onClick={() =>
                    handleDecision(
                      request.id,
                      "APPROVED"
                    )
                  }
                >
                  Approve 1-Time Unlock
                </Button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}

// ============================================================
// Monday Batch Funding
// ============================================================

function BatchFunding() {
  const {
    state,
    executeFunding,
  } = useFieldPay();

  const {
  preview: basePreview,
  bankBalance,
  totalPendingDeductions,
  alreadyFunded,
  canFund,
} = useFundingSummary();

const [open, setOpen] = useState(false);

const [editing, setEditing] =
  useState<string | null>(null);

const [drafts, setDrafts] = useState<
  Record<string, string>
>({});

const edits = new Map<string, number>();

let invalidAmount = false;

for (const [driverId, raw] of Object.entries(
  drafts
)) {
  const amount = parseMondayAmount(raw);

  if (amount === undefined) {
    invalidAmount = true;
  } else {
    edits.set(driverId, amount);
  }
}

const {
  batch: preview,
  error: fundingError,
} = reviewMondayTopUps(
  state,
  basePreview,
  edits
);

const reviewError = invalidAmount
  ? "Enter a valid amount with up to two decimal places."
  : fundingError;

const ownerChange =
  preview.totalScheduledAmount -
  basePreview.totalScheduledAmount;

const reviewKey =
  mondayReviewKey(basePreview);

function resetRow(driverId: string) {
  setDrafts((previous) => {
    const next = { ...previous };

    delete next[driverId];

    return next;
  });

  if (editing === driverId) {
    setEditing(null);
  }
}

function closeBatch() {
  setOpen(false);
  setEditing(null);
  setDrafts({});
}

  const bank = state.merchant.bankAccount;

  const shadowMode =
    state.operatingMode === "SHADOW";

    // ============================================================
    // Copilot → Monday funding confirmation
    // ============================================================

    useLayoutEffect(() => {
      function handleCopilotReview(
        event: Event
      ) {
        if (!(event instanceof CustomEvent)) {
          return;
        }

        if (
          event.detail?.action !==
          "OPEN_FUNDING"
        ) {
          return;
        }

        event.preventDefault();

        if (
          alreadyFunded ||
          shadowMode ||
          !canFund ||
          preview.totalFundedAmount <= 0
        ) {
          document
            .getElementById(
              "fieldpay-monday-funding"
            )
            ?.scrollIntoView({
              behavior: "smooth",
              block: "center",
            });

          return;
        }

        // Open confirmation only.
        // The owner must manually confirm funding.

        setOpen(true);
      }

      window.addEventListener(
        "fieldpay:copilot-review",
        handleCopilotReview
      );

      return () => {
        window.removeEventListener(
          "fieldpay:copilot-review",
          handleCopilotReview
        );
      };
    }, [
      alreadyFunded,
      shadowMode,
      canFund,
      preview.totalFundedAmount,
    ]);

  const activeDrivers = state.drivers.filter(
  isDriverOperational
);

  const weeklyAllocation = activeDrivers.reduce(
    (total, driver) =>
      total + driver.policy.weeklyBudget,
    0
  );

  const existingBalance = activeDrivers.reduce(
    (total, driver) =>
      total + driver.wallet.balance,
    0
  );

  const balanceOffset = activeDrivers.reduce(
    (total, driver) => {
      if (
        driver.wallet.kycStatus !==
        "FULL_KYC_VERIFIED"
      ) {
        return total;
      }

      return (
        total +
        Math.min(
          driver.wallet.balance,
          driver.policy.weeklyBudget
        )
      );
    },
    0
  );

  const completedBatch =
    state.fundingBatches.find(
      (batch) =>
        batch.fundingWeek ===
          preview.fundingWeek &&
        (
          batch.status === "SUCCESS" ||
          batch.status === "PARTIAL"
        )
    );

  const requiredTopUp =
    preview.totalFundedAmount;

  const appliedDeductions =
    preview.totalDeductions;

  const remainingDeductions = Math.max(
    0,
    totalPendingDeductions - appliedDeductions
  );

  const eligibleEntries = preview.entries.filter(
    (entry) => entry.status !== "SKIPPED"
  );

  const fundedWallets = preview.entries.filter(
    (entry) => entry.actualFundedAmount > 0
  ).length;

  const noFundingRequired =
    requiredTopUp === 0 &&
    appliedDeductions === 0;

  const deductionsOnly =
    requiredTopUp === 0 &&
    appliedDeductions > 0;

  const insufficientFunds =
    requiredTopUp > bankBalance;

  const bankBalanceAfter =
    bankBalance - requiredTopUp;

  const capacityAdjustment = Math.max(
    0,
    preview.totalScheduledAmount -
      appliedDeductions -
      requiredTopUp
  );

  const canExecute =
  !reviewError &&
  !alreadyFunded &&
  !shadowMode &&
  !noFundingRequired &&
  !insufficientFunds &&
  eligibleEntries.length > 0 &&
  (
    canFund ||
    deductionsOnly ||
    basePreview.totalFundedAmount > bankBalance
  );

function handleFunding() {
  if (!canExecute) {
    return;
  }

  const result = executeFunding(
    "IMPS",
    edits,
    reviewKey
  );

  if (result.success) {
    closeBatch();
  }
}

  return (
    <>
      <section
        id="fieldpay-monday-funding"
        className="fieldpay-card scroll-mt-6 p-5 sm:p-6"
      >
        {/* Header */}

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-start gap-3.5">
            <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-paytm-light text-paytm-navy">
              <Landmark
                size={21}
                strokeWidth={1.7}
              />
            </div>

            <div>
              <div className="flex flex-wrap items-center gap-2.5">
                <h2 className="text-[15px] font-semibold tracking-[-0.02em] text-ink">
                  Weekly wallet funding
                </h2>

                <span className="rounded-md bg-sky-50 px-2 py-1 text-[10px] font-semibold text-paytm-navy">
                  Smart Top-Up
                </span>
              </div>

              <p className="mt-1 text-[13px] text-ink-muted">
                {bank.bankName} {bank.accountType}
                {" A/c "}
                {bank.maskedAccountNumber}
              </p>

              <div className="mt-2 flex flex-wrap items-center gap-1.5 text-xs text-ink-muted">
                <CalendarDays size={13} />

                {formatDate(preview.fundingWeek)}

                <span>·</span>

                {activeDrivers.length} active wallets
              </div>
            </div>
          </div>

          <Button
            variant={
              alreadyFunded || noFundingRequired
                ? "secondary"
                : "primary"
            }
            disabled={
              alreadyFunded ||
              shadowMode ||
              noFundingRequired
            }
            leftIcon={
              alreadyFunded ? (
                <CheckCircle2 size={17} />
              ) : (
                <Landmark size={17} />
              )
            }
            onClick={() => setOpen(true)}
          >
            {alreadyFunded
              ? "Batch completed"
              : shadowMode
                ? "Funding paused"
                : eligibleEntries.length === 0
                  ? "No eligible wallets"
                  : noFundingRequired
                    ? "No top-up required"
                    : deductionsOnly
                      ? "Review adjustments"
                      : "Run Monday IMPS Batch Load"}
          </Button>
        </div>

        {/* Funding Summary */}

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          {/* Weekly Target */}

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-ink-muted">
              Weekly allocation
            </p>

            <p className="amount mt-2 text-[23px] font-semibold tracking-[-0.03em] text-ink">
              {formatCurrency(weeklyAllocation)}
            </p>

            <p className="mt-1.5 text-[11px] leading-4 text-ink-muted">
              Combined weekly wallet targets
            </p>
          </div>

          {/* Existing Balances */}

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <p className="text-xs font-medium text-ink-muted">
              Existing wallet balances
            </p>

            <p className="amount mt-2 text-[23px] font-semibold tracking-[-0.03em] text-ink">
              {formatCurrency(existingBalance)}
            </p>

            <p className="mt-1.5 text-[11px] leading-4 text-ink-muted">
              Funds already available to drivers
            </p>
          </div>

          {/* Required Top-Up */}

          <div
            className={cn(
              "rounded-xl border p-4",

              alreadyFunded
                ? "border-emerald-100 bg-emerald-50/60"
                : "border-sky-100 bg-[#F0F9FF]"
            )}
          >
            <p
              className={cn(
                "text-xs font-medium",

                alreadyFunded
                  ? "text-emerald-700"
                  : "text-paytm-navy"
              )}
            >
              {alreadyFunded
                ? "Monday batch funded"
                : "Required top-up"}
            </p>

            <p
              className={cn(
                "amount mt-2 text-[23px] font-semibold tracking-[-0.03em]",

                alreadyFunded
                  ? "text-emerald-700"
                  : "text-paytm-navy"
              )}
            >
              {formatCurrency(
                alreadyFunded
                  ? completedBatch?.totalFundedAmount ??
                      0
                  : requiredTopUp
              )}
            </p>

            <p className="mt-1.5 text-[11px] leading-4 text-ink-muted">
              {alreadyFunded
                ? "Processed for this funding week"
                : `${fundedWallets} ${
                    fundedWallets === 1
                      ? "wallet"
                      : "wallets"
                  } require funding`}
            </p>
          </div>
        </div>

        {/* Balance Adjustment Insight */}

        {!alreadyFunded &&
          !shadowMode &&
          balanceOffset > 0 && (
            <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-100 bg-emerald-50/60 px-4 py-3">
              <CheckCircle2
                size={17}
                className="mt-0.5 shrink-0 text-emerald-600"
              />

              <div>
                <p className="text-[13px] font-medium text-emerald-800">
                  {formatCurrency(balanceOffset)}
                  {" "}less funding required
                </p>

                <p className="mt-1 text-xs leading-5 text-emerald-700">
                  Existing wallet balances count
                  towards each driver&apos;s weekly
                  budget. Only the remaining
                  amount is transferred.
                </p>
              </div>
            </div>
          )}

        {/* Completed Batch */}

        {alreadyFunded && completedBatch && (
          <div className="mt-4 flex items-start gap-2.5 rounded-xl border border-emerald-100 bg-emerald-50/60 px-4 py-3">
            <CheckCircle2
              size={17}
              className="mt-0.5 shrink-0 text-emerald-600"
            />

            <div>
              <p className="text-[13px] font-medium text-emerald-800">
                Monday funding batch processed
              </p>

              <p className="mt-1 text-xs leading-5 text-emerald-700">
                {formatCurrency(
                  completedBatch.totalFundedAmount
                )}
                {" "}credited across{" "}
                {
                  completedBatch.entries.filter(
                    (entry) =>
                      entry.actualFundedAmount > 0
                  ).length
                }
                {" "}wallets. Duplicate funding
                is disabled for this week.
              </p>
            </div>
          </div>
        )}

        {/* Pending Adjustments */}

        {!alreadyFunded &&
          totalPendingDeductions > 0 && (
            <div className="mt-3 rounded-xl border border-amber-100 bg-amber-50 px-4 py-3">
              <p className="text-xs font-medium text-amber-800">
                {formatCurrency(
                  appliedDeductions
                )}
                {" "}in adjustments included
                in this batch.
              </p>

              {remainingDeductions > 0 && (
                <p className="mt-1 text-xs leading-5 text-amber-700">
                  {formatCurrency(
                    remainingDeductions
                  )}
                  {" "}will carry forward to a
                  future eligible top-up.
                </p>
              )}
            </div>
          )}

        {/* Funding Information */}

        <div className="mt-5 flex items-start gap-2 border-t border-line pt-4">
          <ShieldCheck
            size={15}
            className="mt-0.5 shrink-0 text-emerald-600"
          />

          <p className="text-xs leading-5 text-ink-muted">
            Direct bank-to-wallet funding
            simulation. Each wallet is checked
            against its ₹2,00,000 balance limit.
          </p>
        </div>
      </section>

      {/* Confirmation Modal */}

      <Modal
        open={open}
        onClose={closeBatch}
        title="Review Monday top-up"
        description="Review or edit individual top-ups for this week. Enter ₹0 to skip a driver. Saved weekly budgets remain unchanged."
        icon={<Landmark size={20} />}
        size="lg"
        footer={
          <>
            <Button
              variant="outline"
              onClick={closeBatch}
            >
              Cancel
            </Button>

            <Button
              disabled={!canExecute}
              onClick={handleFunding}
              leftIcon={<Check size={16} />}
            >
              {deductionsOnly
                ? "Confirm adjustments"
                : `Confirm ${formatCurrency(
                requiredTopUp,
                requiredTopUp % 100 !== 0
              )}`}
            </Button>
          </>
        }
      >
        <div className="space-y-5">
          {/* Bank Account */}

          <div className="rounded-xl border border-line bg-slate-50 p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs text-ink-muted">
                  Funding account
                </p>

                <p className="mt-1 text-sm font-semibold text-ink">
                  {bank.bankName} {bank.accountType}
                  {" "}
                  {bank.maskedAccountNumber}
                </p>
              </div>

              <div className="text-right">
                <p className="text-xs text-ink-muted">
                  Available balance
                </p>

                <p className="amount mt-1 text-sm font-semibold text-ink">
                  {formatCurrency(bankBalance)}
                </p>
              </div>
            </div>
          </div>

          {reviewError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-xl border border-rose-100 bg-rose-50 p-3"
            >
              <AlertTriangle
                size={16}
                className="mt-0.5 shrink-0 text-rose-600"
              />

              <p className="text-xs leading-5 text-rose-700">
                {reviewError}
              </p>
            </div>
          )}

          {/* Driver Breakdown */}

          <div>
            <div className="mb-3 flex items-center justify-between gap-3">
              <h3 className="text-sm font-semibold text-ink">
                Driver-wise breakdown
              </h3>

              <Badge variant="brand">
                {fundedWallets} top-ups
              </Badge>
            </div>

            <div className="overflow-hidden rounded-xl border border-line">
              {/* Desktop Header */}

              <div className="hidden grid-cols-[1.4fr_1fr_1fr_1.2fr] gap-3 border-b border-line bg-slate-50 px-4 py-3 text-xs font-medium text-ink-muted sm:grid">
                <span>Driver</span>

                <span className="text-right">
                  Weekly target
                </span>

                <span className="text-right">
                  Available
                </span>

                <span className="text-right">
                  Top-up
                </span>
              </div>

              {/* Driver Rows */}

              <div className="divide-y divide-line">
                {basePreview.entries
                .filter((entry) =>
                  activeDrivers.some(
                    (driver) =>
                      driver.id === entry.driverId
                  )
                )
                .map((original) => {
                  const entry =
                    preview.entries.find(
                      (item) =>
                        item.driverId === original.driverId
                    ) ?? original;

                  const id = entry.driverId;

                  const driver = state.drivers.find(
                    (item) => item.id === id
                  );

                  const target =
                    driver?.policy.weeklyBudget ?? 0;

                  const changed =
                    Object.prototype.hasOwnProperty.call(
                      drafts,
                      id
                    );

                  const skipped =
                    entry.status === "SKIPPED";

                  const noTopUp =
                    !changed &&
                    entry.actualFundedAmount === 0 &&
                    entry.deductionAmount === 0 &&
                    !skipped;

                  const aboveTarget =
                    changed &&
                    !skipped &&
                    entry.resultingBalance > target;
                  return (
                    <div
                      key={entry.id}
                      className="px-4 py-4"
                    >
                      <div className="grid grid-cols-3 items-center gap-3 sm:grid-cols-[1.4fr_1fr_1fr_1.2fr]">
                        <div className="col-span-3 min-w-0 sm:col-span-1">
                          <p className="text-[13px] font-medium text-ink">
                            {driver?.name ??
                              "Unknown driver"}
                          </p>

                          {noTopUp && (
                            <p className="mt-1 text-[11px] text-emerald-600">
                              Target already met
                            </p>
                          )}

                          {skipped && (
                            <p className="mt-1 text-[11px] text-amber-700">
                              Skipped
                            </p>
                          )}
                        </div>

                        <div className="sm:text-right">
                          <p className="mb-1 text-[10px] text-ink-muted sm:hidden">
                            Weekly target
                          </p>

                          <p className="amount text-[13px] font-medium text-ink">
                            {formatCurrency(target)}
                          </p>
                        </div>

                        <div className="text-center sm:text-right">
                          <p className="mb-1 text-[10px] text-ink-muted sm:hidden">
                            Available
                          </p>

                          <p className="amount text-[13px] text-ink-secondary">
                            {formatCurrency(
                              entry.previousBalance
                            )}
                          </p>
                        </div>

                        <div className="text-right">
                          <p className="mb-1 text-[10px] text-ink-muted sm:hidden">
                            Top-up
                          </p>

                          {editing === id ? (
                            <div className="flex items-center justify-end gap-1.5">
                              <div className="flex min-w-0 items-center gap-1 rounded-lg border border-sky-400 bg-white px-2 py-1.5 focus-within:ring-2 focus-within:ring-sky-100">
                                <span className="text-xs text-ink-muted">
                                  ₹
                                </span>

                                <input
                                  autoFocus
                                  type="text"
                                  inputMode="decimal"
                                  aria-label={`Top-up for ${driver?.name}`}
                                  value={
                                    drafts[id] ??
                                    String(
                                      original.actualFundedAmount / 100
                                    )
                                  }
                                  onFocus={(event) =>
                                    event.target.select()
                                  }
                                  onChange={(event) => {
                                    const value = event.target.value;

                                    setDrafts((previous) => ({
                                      ...previous,
                                      [id]: value,
                                    }));
                                  }}
                                  onKeyDown={(event) => {
                                    if (event.key === "Enter") {
                                      event.preventDefault();

                                      if (!reviewError) {
                                        setEditing(null);
                                      }
                                    }

                                    if (event.key === "Escape") {
                                      event.preventDefault();
                                      event.stopPropagation();

                                      resetRow(id);
                                    }
                                  }}
                                  className="w-full min-w-0 max-w-[76px] bg-transparent text-right text-[13px] font-semibold text-ink outline-none"
                                />
                              </div>

                              <button
                                type="button"
                                aria-label="Finish editing"
                                disabled={!!reviewError}
                                onClick={() => setEditing(null)}
                                className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-emerald-50 text-emerald-700 transition-colors hover:bg-emerald-100 disabled:opacity-40"
                              >
                                <Check size={15} />
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              disabled={
                                original.status === "SKIPPED" ||
                                !!reviewError
                              }
                              onClick={() => setEditing(id)}
                              aria-label={`Edit top-up for ${driver?.name}`}
                              className={cn(
                                "group inline-flex items-center justify-end gap-2",

                                "rounded-lg py-1 pl-2",

                                "transition-colors hover:bg-sky-50",

                                "disabled:cursor-default disabled:hover:bg-transparent"
                              )}
                            >
                              <span
                                className={cn(
                                  "amount whitespace-nowrap text-[13px] font-semibold",

                                  entry.actualFundedAmount > 0
                                    ? "text-emerald-700"
                                    : "text-ink-muted"
                                )}
                              >
                                {entry.actualFundedAmount > 0
                                  ? "+"
                                  : ""}

                                {formatCurrency(
                                  entry.actualFundedAmount,
                                  entry.actualFundedAmount % 100 !== 0
                                )}
                              </span>

                              {original.status !== "SKIPPED" && (
                                <Pencil
                                  size={13}
                                  strokeWidth={1.8}
                                  className="shrink-0 text-slate-400 transition-colors group-hover:text-paytm-navy"
                                />
                              )}
                            </button>
                          )}

                          {changed && (
                            <div className="mt-1 flex items-center justify-end gap-2">
                              <span className="text-[10px] font-medium text-sky-700">
                                Edited
                              </span>

                              <button
                                type="button"
                                onClick={() => resetRow(id)}
                                className="text-[10px] font-medium text-ink-muted hover:text-paytm-navy hover:underline"
                              >
                                Reset
                              </button>
                            </div>
                          )}
                        </div>
                      </div>

                      {aboveTarget && !reviewError && (
                        <div className="mt-2 flex items-start gap-2 rounded-lg bg-amber-50 px-3 py-2">
                          <AlertTriangle
                            size={13}
                            className="mt-0.5 shrink-0 text-amber-600"
                          />

                          <p className="text-[11px] leading-4 text-amber-800">
                            Above weekly target by{" "}
                            {formatCurrency(
                              entry.resultingBalance - target,
                              true
                            )}
                            . This exception applies only to
                            the current batch.
                          </p>
                        </div>
                      )}

                      {/* Individual adjustments */}

                      {entry.deductionAmount >
                        0 && (
                        <div className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-amber-50 px-3 py-2 text-[11px] text-amber-800">
                          <span>
                            Owner-approved deduction
                          </span>

                          <span className="amount font-medium">
                            −
                            {formatCurrency(
                              entry.deductionAmount
                            )}
                          </span>
                        </div>
                      )}

                      {/* Skipped or restricted funding */}

                      {(skipped ||
                        entry.status ===
                          "PARTIAL") &&
                        entry.reason && (
                          <p className="mt-2 text-[11px] leading-4 text-amber-700">
                            {entry.reason}
                          </p>
                        )}

                      {/* Resulting wallet balance */}

                      {!skipped && !noTopUp && (
                        <div className="mt-2 flex items-center justify-between text-[11px] text-ink-muted">
                          <span>
                            Balance after funding
                          </span>

                          <span className="amount font-medium text-ink-secondary">
                            {formatCurrency(
                              entry.resultingBalance,
                              entry.resultingBalance % 100 !== 0
                            )}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Funding Calculation */}

          <div className="rounded-xl border border-slate-200 bg-white p-4">
            <h3 className="mb-4 text-sm font-semibold text-ink">
              Funding summary
            </h3>

            <div className="space-y-3">
              <div className="flex items-center justify-between gap-3 text-[13px] text-ink-secondary">
                <span>Weekly allocation</span>

                <span className="amount font-medium">
                  {formatCurrency(
                    weeklyAllocation
                  )}
                </span>
              </div>

              <div className="flex items-center justify-between gap-3 text-[13px] text-ink-secondary">
                <span>
                  Existing balances applied
                </span>

                <span className="amount font-medium text-emerald-700">
                  −{formatCurrency(balanceOffset)}
                </span>
              </div>

              {weeklyAllocation -
                balanceOffset -
                basePreview.totalScheduledAmount >
                0 && (
                <div className="flex items-center justify-between gap-3 text-[13px] text-ink-secondary">
                  <span>
                    Ineligible wallet allocation
                  </span>

                  <span className="amount font-medium">
                    −
                    {formatCurrency(
                      weeklyAllocation -
                        balanceOffset -
                        basePreview.totalScheduledAmount
                    )}
                  </span>
                </div>
              )}

              {ownerChange !== 0 && (
                <div className="flex items-center justify-between gap-3 text-[13px]">
                  <span className="text-ink-secondary">
                    One-time owner adjustments
                  </span>

                  <span
                    className={cn(
                      "amount font-medium",

                      ownerChange > 0
                        ? "text-amber-700"
                        : "text-emerald-700"
                    )}
                  >
                    {ownerChange > 0 ? "+" : "−"}

                    {formatCurrency(
                      Math.abs(ownerChange),
                      true
                    )}
                  </span>
                </div>
              )}

              {capacityAdjustment > 0 && (
                <div className="flex items-center justify-between gap-3 text-[13px] text-ink-secondary">
                  <span>
                    Wallet capacity adjustment
                  </span>

                  <span className="amount font-medium">
                    −
                    {formatCurrency(
                      capacityAdjustment
                    )}
                  </span>
                </div>
              )}

              {appliedDeductions > 0 && (
                <div className="flex items-center justify-between gap-3 text-[13px] text-ink-secondary">
                  <span>Scheduled deductions</span>

                  <span className="amount font-medium text-amber-700">
                    −
                    {formatCurrency(
                      appliedDeductions
                    )}
                  </span>
                </div>
              )}

              <div className="flex items-center justify-between gap-3 border-t border-line pt-4">
                <span className="font-semibold text-ink">
                  Total bank debit
                </span>

                <span className="amount text-xl font-semibold text-paytm-navy">
                  {formatCurrency(
                    requiredTopUp,
                    requiredTopUp % 100 !== 0
                  )}
                </span>
              </div>

              {!insufficientFunds && (
                <div className="flex items-center justify-between gap-3 text-xs text-ink-muted">
                  <span>Bank balance after funding</span>

                  <span className="amount">
                    {formatCurrency(
                      bankBalanceAfter,
                      bankBalanceAfter % 100 !== 0
                    )}
                  </span>
                </div>
              )}
            </div>
          </div>

          {/* Errors */}

          {insufficientFunds && (
            <div className="flex items-start gap-2 rounded-xl border border-rose-100 bg-rose-50 p-3">
              <AlertTriangle
                size={16}
                className="mt-0.5 shrink-0 text-rose-600"
              />

              <p className="text-xs leading-5 text-rose-700">
                Insufficient business account
                balance. Add funds before
                processing this batch.
              </p>
            </div>
          )}

          {!canFund &&
            !canExecute &&
            !insufficientFunds &&
            !deductionsOnly &&
            !noFundingRequired && (
              <p className="rounded-lg bg-rose-50 p-3 text-xs text-rose-700">
                Funding is unavailable. Check
                wallet eligibility and batch
                status.
              </p>
            )}

          {/* Simulation Disclosure */}

          <div className="flex items-start gap-2">
            <ShieldCheck
              size={15}
              className="mt-0.5 shrink-0 text-emerald-600"
            />

            <p className="text-xs leading-5 text-ink-muted">
              This demo immediately simulates
              the upcoming Monday IMPS batch.
              No real bank transfer will occur.
            </p>
          </div>
        </div>
      </Modal>
    </>
  );
}

// ============================================================
// Combined Overview Components
// ============================================================

export default function OverviewTab() {
  const { state } = useFieldPay();

  const roi = selectSubscriptionROI(state);

  return (
    <>
      <EmergencyRequests />

      <FuelDriftChart />

      <BatchFunding />

      <div className="flex items-start gap-2 px-1">
        <ShieldCheck
          size={15}
          className="mt-0.5 shrink-0 text-emerald-600"
        />

        <p className="text-xs leading-5 text-ink-muted">
          {roi.breakEvenPercentage !== null && (
            <>
              Preventing just{" "}
              <span className="font-semibold text-ink-secondary">
                {roi.breakEvenPercentage.toFixed(2)}%
              </span>
              {" "}of fleet spending leakage covers your{" "}
              <span className="font-semibold text-ink-secondary">
                {formatCurrency(roi.subscriptionCost)}
                /month
              </span>
              {" "}subscription.
            </>
          )}
        </p>
      </div>
    </>
  );
}