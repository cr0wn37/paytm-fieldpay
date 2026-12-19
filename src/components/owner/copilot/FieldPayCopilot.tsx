"use client";

import {
  useEffect,
  useRef,
  useState,
} from "react";

import { flushSync } from "react-dom";

import {
  ArrowRight,
  ArrowUp,
  BotMessageSquare,
  ChevronRight,
  CircleAlert,
  CircleCheck,
  Fuel,
  Landmark,
  LoaderCircle,
  MessageSquarePlus,
  Sparkles,
  Wallet,
  X,
  Mic,
  Square,
} from "lucide-react";

import {
  useFieldPay,
} from "../../../hooks/useFieldPay";

import {
  useFieldPayCopilot,
} from "../../../hooks/useFieldPayCopilot";

import type {
  CopilotAnswer,
  CopilotCardType,
} from "../../../lib/copilotTypes";

import type {
  OwnerTab,
} from "../../../lib/types";

// ============================================================
// Formatting
// ============================================================

function money(value: number): string {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    minimumFractionDigits: 0,
    maximumFractionDigits: 2,
  }).format(value);
}

function percentage(value: number): string {
  return `${value > 0 ? "+" : ""}${value.toFixed(1)}%`;
}

// ============================================================
// Reusable financial rows
// ============================================================

function FinancialRow({
  label,
  value,
  tone = "normal",
}: {
  label: string;
  value: string;
  tone?: "normal" | "positive" | "warning" | "danger";
}) {
  const colors = {
    normal: "text-slate-900",
    positive: "text-emerald-700",
    warning: "text-amber-700",
    danger: "text-rose-700",
  };

  return (
    <div className="flex items-start justify-between gap-4 py-2.5">
      <span className="text-[13px] leading-5 text-slate-500">
        {label}
      </span>

      <span
        className={`text-right text-[13px] font-semibold tabular-nums ${colors[tone]}`}
      >
        {value}
      </span>
    </div>
  );
}

// ============================================================
// Highlighted financial metric
// ============================================================

function Highlight({
  label,
  value,
  description,
  tone = "blue",
}: {
  label: string;
  value: string;
  description?: string;
  tone?: "blue" | "green" | "rose";
}) {
  const styles = {
    blue: "border-sky-100 bg-sky-50/70 text-[#002970]",
    green: "border-emerald-100 bg-emerald-50/70 text-emerald-800",
    rose: "border-rose-100 bg-rose-50/70 text-rose-800",
  };

  return (
    <div
      className={`rounded-xl border p-4 ${styles[tone]}`}
    >
      <p className="text-xs font-medium">
        {label}
      </p>

      <p className="mt-1.5 text-[26px] font-semibold tracking-[-0.04em] tabular-nums">
        {value}
      </p>

      {description && (
        <p className="mt-1 text-xs leading-5 opacity-80">
          {description}
        </p>
      )}
    </div>
  );
}

// ============================================================
// Advisory messages
// ============================================================

function Advisory({
  messages,
}: {
  messages: string[];
}) {
  if (messages.length === 0) {
    return null;
  }

  return (
    <div className="space-y-2 rounded-xl border border-amber-100 bg-amber-50/70 p-3">
      {messages.map((message, index) => (
        <div
          key={`${message}-${index}`}
          className="flex items-start gap-2"
        >
          <CircleAlert
            size={14}
            className="mt-0.5 shrink-0 text-amber-600"
          />

          <p className="text-xs leading-5 text-amber-800">
            {message}
          </p>
        </div>
      ))}
    </div>
  );
}

// ============================================================
// Comparison component
// ============================================================

function Comparison({
  label,
  current,
  proposed,
}: {
  label: string;
  current: number;
  proposed: number;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-3.5">
      <p className="mb-3 text-xs font-medium text-slate-500">
        {label}
      </p>

      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] text-slate-500">
            Current
          </p>

          <p className="mt-1 text-base font-medium tabular-nums text-slate-700">
            {money(current)}
          </p>
        </div>

        <ArrowRight
          size={16}
          className="text-slate-300"
        />

        <div className="text-right">
          <p className="text-[11px] text-slate-500">
            Proposed
          </p>

          <p className="mt-1 text-base font-semibold tabular-nums text-[#002970]">
            {money(proposed)}
          </p>
        </div>
      </div>
    </div>
  );
}

// ============================================================
// Financial answer cards
// ============================================================

type CopilotNavigationAction =
  | "OPEN_FUNDING"
  | "REVIEW_POLICY"
  | "REVIEW_OFFBOARDING";

interface InsightCardProps {
  answer: CopilotAnswer;

  card: CopilotCardType;

  navigate: (
    tab: OwnerTab,
    action?: CopilotNavigationAction,
    driverId?: string | null,
    proposedBudget?: number
  ) => void;
}

function InsightCard({
  answer,
  card,
  navigate,
}: InsightCardProps) {
  const intelligence = answer.intelligence;

  if (!intelligence) {
    return null;
  }

  const {
    snapshot,
    mondayRecommendation,
    financialImpact,
    attention,
  } = intelligence;

  const driver = snapshot.drivers.find(
    (item) => item.id === answer.driverId
  );

  function action(
  label: string,
  tab: OwnerTab,
  navigationAction?: CopilotNavigationAction,
  driverId?: string | null,
  proposedBudget?: number
) {
  return (
    <button
      type="button"
      onClick={() =>
        navigate(
          tab,
          navigationAction,
          driverId,
          proposedBudget
        )
      }
      className="mt-1 flex w-full items-center justify-between rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-left text-[13px] font-semibold text-[#002970] transition-colors hover:border-sky-300 hover:bg-sky-50"
    >
      {label}

      <ArrowRight size={15} />
    </button>
  );
}

  switch (card) {
    // ========================================================
    // Fleet attention
    // ========================================================

    case "ATTENTION":
      return (
        <div className="space-y-3">
          {attention.length === 0 ? (
            <div className="flex items-center gap-2 rounded-xl bg-emerald-50 p-4 text-sm text-emerald-700">
              <CircleCheck size={18} />

              No outstanding attention items.
            </div>
          ) : (
            attention.map((item) => (
              <div
                key={item.driverId}
                className="rounded-xl border border-slate-200 bg-white p-4"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-sm font-semibold text-slate-900">
                      {item.driverName}
                    </p>

                    <p className="mt-1 text-xs text-slate-500">
                      {item.vehicleNumber}
                    </p>
                  </div>

                  <span
                    className={`rounded-md px-2 py-1 text-[10px] font-semibold ${
                      item.priority === "HIGH"
                        ? "bg-rose-50 text-rose-700"
                        : item.priority === "MEDIUM"
                          ? "bg-amber-50 text-amber-700"
                          : "bg-slate-100 text-slate-600"
                    }`}
                  >
                    {item.priority}
                  </span>
                </div>

                <div className="mt-3 space-y-2">
                  {item.reasons.map(
                    (reason) => (
                      <div
                        key={reason}
                        className="flex items-start gap-2"
                      >
                        <span className="mt-2 h-1.5 w-1.5 shrink-0 rounded-full bg-slate-400" />

                        <p className="text-xs leading-5 text-slate-600">
                          {reason}
                        </p>
                      </div>
                    )
                  )}
                </div>

                {item.estimatedFuelExcess >
                  0 && (
                  <div className="mt-3 border-t border-slate-100 pt-3">
                    <p className="text-xs text-slate-500">
                      Estimated excess fuel spend
                    </p>

                    <p className="mt-1 text-lg font-semibold text-rose-700">
                      {money(
                        item.estimatedFuelExcess
                      )}
                    </p>
                  </div>
                )}
              </div>
            ))
          )}

          {action(
            "Review flagged expenses",
            "audit"
          )}
        </div>
      );

    // ========================================================
    // Fleet summary
    // ========================================================

    case "FLEET_OVERVIEW":
      return (
        <div className="space-y-3">
          <Highlight
            label="Fleet spending · Last 30 days"
            value={money(
              snapshot.financials
                .monthlyFleetSpend
            )}
          />

          <div className="divide-y divide-slate-100">
            <FinancialRow
              label="Active drivers"
              value={String(
                snapshot.fleet.activeDrivers
              )}
            />

            <FinancialRow
              label="Available wallet pool"
              value={money(
                snapshot.financials
                  .availableWalletPool
              )}
            />

            <FinancialRow
              label="This week's spending"
              value={money(
                snapshot.financials
                  .currentWeekSpend
              )}
            />

            <FinancialRow
              label="Flagged expenses"
              value={String(
                snapshot.reviewSummary.redFlags
              )}
              tone="danger"
            />

            <FinancialRow
              label="Pending proofs"
              value={String(
                snapshot.reviewSummary
                  .pendingProofs
              )}
            />

            <FinancialRow
              label="Potential GST credit"
              value={money(
                financialImpact
                  .potentialRecoverableITC
              )}
              tone="positive"
            />
          </div>

          {action("Open overview", "overview")}
        </div>
      );

    // ========================================================
    // Wallet balances
    // ========================================================

    case "WALLETS": {
      const wallets = driver
        ? [driver]
        : snapshot.drivers.filter(
            (item) => item.operational
          );

      return (
        <div className="space-y-3">
          <Highlight
            label={
              driver
                ? `${driver.name}'s wallet`
                : "Available fleet balance"
            }
            value={money(
              driver
                ? driver.wallet.balance
                : snapshot.financials
                    .availableWalletPool
            )}
            description={
              driver
                ? driver.vehicleNumber ??
                  undefined
                : `${wallets.length} active driver wallets`
            }
          />

          <div className="divide-y divide-slate-100">
            {wallets.map((item) => (
              <FinancialRow
                key={item.id}
                label={item.name}
                value={money(
                  item.wallet.balance
                )}
              />
            ))}
          </div>

          {!driver &&
            snapshot.financials
              .frozenWalletPool > 0 && (
              <FinancialRow
                label="Frozen wallet balances"
                value={money(
                  snapshot.financials
                    .frozenWalletPool
                )}
                tone="warning"
              />
            )}

          {action(
            "Manage driver wallets",
            "policies"
          )}
        </div>
      );
    }

    // ========================================================
    // Monday funding
    // ========================================================

    case "MONDAY_FUNDING": {
      const funding = mondayRecommendation;

      return (
        <div className="space-y-3">
          <Highlight
            label={
              funding.alreadyCompleted
                ? "Current top-up estimate"
                : "Recommended Monday IMPS load"
            }
            value={money(
              funding.totalRecommendedFunding
            )}
            description={`${funding.eligibleDrivers} eligible driver wallets`}
          />

          <div className="divide-y divide-slate-100">
            <FinancialRow
              label="Weekly budget targets"
              value={money(
                funding.totalWeeklyBudget
              )}
            />

            <FinancialRow
              label="Existing funds reused"
              value={money(
                funding.avoidedFunding
              )}
              tone="positive"
            />

            <FinancialRow
              label="Approved deductions"
              value={money(
                funding.totalApprovedDeductions
              )}
            />

            <FinancialRow
              label="Available bank balance"
              value={money(
                funding.availableBankBalance
              )}
            />
          </div>

          <p className="pt-2 text-xs font-semibold tracking-wide text-slate-500 uppercase">
            Driver allocation
          </p>

          {funding.recommendations
            .filter((item) => item.eligible)
            .map((item) => (
              <div
                key={item.driverId}
                className="rounded-xl border border-slate-200 bg-white p-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-[13px] font-semibold text-slate-900">
                      {item.driverName}
                    </p>

                    <p className="mt-1 text-[11px] text-slate-500">
                      {item.vehicleNumber}
                    </p>
                  </div>

                  <p className="text-base font-semibold tabular-nums text-[#002970]">
                    {money(
                      item.recommendedTopUp
                    )}
                  </p>
                </div>

                <p className="mt-3 text-xs leading-5 text-slate-500">
                  {money(item.weeklyBudget)}
                  {" target − "}
                  {money(item.walletBalance)}
                  {" available"}

                  {item.approvedDeduction >
                    0 && (
                    <>
                      {" − "}
                      {money(
                        item.approvedDeduction
                      )}
                      {" deduction"}
                    </>
                  )}
                </p>

                {item.requiresReview && (
                  <div className="mt-2 flex items-center gap-1.5 text-xs font-medium text-amber-700">
                    <CircleAlert size={13} />
                    Review recommended
                  </div>
                )}

                {item.reasons
                  .slice(1, 3)
                  .map((reason) => (
                    <p
                      key={reason}
                      className="mt-1.5 text-xs leading-5 text-slate-500"
                    >
                      {reason}
                    </p>
                  ))}
              </div>
            ))}

          <Advisory
            messages={funding.warnings}
          />

          {funding.canProceed &&
            action(
              "Review Monday Batch",
              "overview",
              "OPEN_FUNDING"
            )}

          <p className="text-[11px] leading-5 text-slate-500">
            Funding requires owner confirmation.
            No transfer has been initiated.
          </p>
        </div>
      );
    }

    // ========================================================
    // Fuel analytics and estimated financial impact
    // ========================================================

    case "FUEL_IMPACT": {
      const vehicles =
        financialImpact.fuelBreakdown.filter(
          (item) =>
            !answer.driverId ||
            item.driverId === answer.driverId
        );

      if (vehicles.length === 0) {
        return (
          <p className="rounded-xl bg-slate-50 p-4 text-sm text-slate-600">
            Insufficient trip history for a
            reliable fuel comparison.
          </p>
        );
      }

      const excess = answer.driverId
        ? vehicles[0].estimatedExcessSpend
        : financialImpact
            .estimatedFuelExcess30Days;

      return (
        <div className="space-y-3">
          <Highlight
            label={
              answer.driverId
                ? "Estimated excess fuel spend"
                : "Estimated excess · Flagged vehicles"
            }
            value={money(excess)}
            description="Last 30 days · Compared with expected fuel costs"
            tone={excess > 0 ? "rose" : "green"}
          />

          {vehicles.map((item) => (
            <div
              key={item.driverId}
              className="rounded-xl border border-slate-200 bg-white p-4"
            >
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-sm font-semibold text-slate-900">
                    {item.driverName}
                  </p>

                  <p className="mt-1 text-xs text-slate-500">
                    {item.vehicleNumber}
                  </p>
                </div>

                <span
                  className={`rounded-md px-2 py-1 text-xs font-semibold ${
                    item.flagged
                      ? "bg-rose-50 text-rose-700"
                      : "bg-slate-100 text-slate-700"
                  }`}
                >
                  {percentage(
                    item.driftPercentage
                  )}
                </span>
              </div>

              <div className="mt-3 divide-y divide-slate-100">
                <FinancialRow
                  label="Expected cost"
                  value={`${money(
                    item.expectedCostPerKm
                  )}/km`}
                />

                <FinancialRow
                  label="Actual cost"
                  value={`${money(
                    item.actualCostPerKm
                  )}/km`}
                />

                <FinancialRow
                  label="Distance travelled"
                  value={`${item.distanceKm.toLocaleString(
                    "en-IN"
                  )} km`}
                />

                <FinancialRow
                  label="Excess cost per km"
                  value={money(
                    item.excessCostPerKm
                  )}
                  tone={
                    item.flagged
                      ? "danger"
                      : "normal"
                  }
                />
              </div>
            </div>
          ))}

          <p className="text-xs leading-5 text-slate-500">
            This estimate compares recorded fuel
            costs with the expected baseline.
            Route conditions, traffic and vehicle
            maintenance may also explain the
            difference.
          </p>

          {action(
            "Investigate fuel expenses",
            "audit"
          )}
        </div>
      );
    }

    // ========================================================
    // Driver expenses
    // ========================================================

    case "DRIVER_EXPENSES": {
      const drivers = driver
        ? [driver]
        : snapshot.drivers;

      return (
        <div className="space-y-3">
          {drivers.map((item) => (
            <div
              key={item.id}
              className="rounded-xl border border-slate-200 bg-white p-4"
            >
              <p className="text-sm font-semibold text-slate-900">
                {item.name}
              </p>

              <p className="mt-1 text-xs text-slate-500">
                {item.vehicleNumber}
              </p>

              <div className="mt-3 divide-y divide-slate-100">
                <FinancialRow
                  label="This week"
                  value={money(
                    item.spending.currentWeek
                  )}
                />

                <FinancialRow
                  label="Last 30 days"
                  value={money(
                    item.spending.last30Days
                  )}
                />

                <FinancialRow
                  label="Diesel"
                  value={money(
                    item.spending.diesel
                  )}
                />

                <FinancialRow
                  label="Tyres & spares"
                  value={money(
                    item.spending
                      .tyresAndSpares
                  )}
                />

                <FinancialRow
                  label="Repairs"
                  value={money(
                    item.spending.repairs
                  )}
                />

                <FinancialRow
                  label="Driver bhatta"
                  value={money(
                    item.spending.bhatta
                  )}
                />
              </div>
            </div>
          ))}

          {action(
            "Open expense audit",
            "audit"
          )}
        </div>
      );
    }

    // ========================================================
    // Expense review
    // ========================================================

    case "FLAGGED_EXPENSES": {
      const records =
        snapshot.reviewEvidence.filter(
          (item) =>
            !answer.driverId ||
            item.driverId === answer.driverId
        );

      return (
        <div className="space-y-3">
          <Highlight
            label="Unresolved red flags"
            value={String(
              driver
                ? driver.audit.redFlags
                : snapshot.reviewSummary
                    .redFlags
            )}
            tone="rose"
          />

          {records.slice(0, 6).map((item) => {
            const owner =
              snapshot.drivers.find(
                (entry) =>
                  entry.id === item.driverId
              );

            return (
              <div
                key={item.transactionId}
                className="rounded-xl border border-slate-200 p-3.5"
              >
                <div className="flex justify-between gap-3">
                  <p className="text-[13px] font-semibold text-slate-900">
                    {item.merchant}
                  </p>

                  <p className="shrink-0 text-sm font-semibold">
                    {money(item.paidAmount)}
                  </p>
                </div>

                <p className="mt-1 text-xs text-slate-500">
                  {owner?.name} ·{" "}
                  {item.transactionId}
                </p>

                {item.reasons
                  .slice(0, 2)
                  .map((reason) => (
                    <p
                      key={reason}
                      className="mt-2 text-xs leading-5 text-slate-600"
                    >
                      {reason}
                    </p>
                  ))}
              </div>
            );
          })}

          {action(
            "Review all exceptions",
            "audit"
          )}
        </div>
      );
    }

    // ========================================================
    // GST
    // ========================================================

    case "GST_SUMMARY":
      return (
        <div className="space-y-3">
          <Highlight
            label="Potential recoverable GST credit"
            value={money(
              financialImpact
                .potentialRecoverableITC
            )}
            tone="green"
            description="Based on cleared eligible invoices"
          />

          {action(
            "Open GST & Tally",
            "gst"
          )}
        </div>
      );

    // ========================================================
    // Pending proofs
    // ========================================================

    case "PROOFS":
      return (
        <div className="space-y-3">
          <Highlight
            label="Outstanding proofs"
            value={String(
              driver
                ? driver.audit.pendingProofs
                : snapshot.reviewSummary
                    .pendingProofs
            )}
          />

          {snapshot.drivers
            .filter(
              (item) =>
                item.audit.pendingProofs > 0 &&
                (!driver ||
                  driver.id === item.id)
            )
            .map((item) => (
              <FinancialRow
                key={item.id}
                label={item.name}
                value={`${item.audit.pendingProofs} pending · ${item.audit.overdueProofs} overdue`}
              />
            ))}

          {action("Open audit", "audit")}
        </div>
      );

    // ========================================================
    // Emergency requests
    // ========================================================

    case "EMERGENCIES":
      return (
        <div className="space-y-3">
          <Highlight
            label="Pending emergency requests"
            value={String(
              snapshot.reviewSummary
                .pendingEmergencyRequests
            )}
          />

          {snapshot.emergencyRequests.map(
            (request) => {
              const owner =
                snapshot.drivers.find(
                  (item) =>
                    item.id === request.driverId
                );

              return (
                <FinancialRow
                  key={request.requestId}
                  label={
                    owner?.name ??
                    request.driverId
                  }
                  value={money(request.amount)}
                  tone="warning"
                />
              );
            }
          )}

          {action(
            "Review emergency requests",
            "overview"
          )}
        </div>
      );

    // ========================================================
    // Driver lifecycle
    // ========================================================

    case "DRIVER_STATUS":
      return (
        <div className="space-y-3">
          <div className="divide-y divide-slate-100">
            {(driver
              ? [driver]
              : snapshot.drivers
            ).map((item) => (
              <FinancialRow
                key={item.id}
                label={item.name}
                value={item.status
                  .replaceAll("_", " ")
                  .toLowerCase()}
                tone={
                  item.operational
                    ? "positive"
                    : "warning"
                }
              />
            ))}
          </div>

          {action(
            "Manage drivers",
            "policies"
          )}
        </div>
      );

    // ========================================================
    // Balance recalls
    // ========================================================

    case "RECALLS":
      return (
        <div className="space-y-3">
          <Highlight
            label="Pending wallet recalls"
            value={money(
              snapshot.financials.pendingRecall
            )}
          />

          {snapshot.drivers
            .filter(
              (item) =>
                item.funding.pendingRecall > 0
            )
            .map((item) => (
              <FinancialRow
                key={item.id}
                label={item.name}
                value={money(
                  item.funding.pendingRecall
                )}
              />
            ))}

          {action(
            "Review driver records",
            "policies"
          )}
        </div>
      );

    // ========================================================
    // Budget what-if simulation
    // ========================================================

    case "BUDGET_SIMULATION": {
      const simulation = answer.simulation;

      if (
        !simulation ||
        simulation.type !==
          "BUDGET_SIMULATION"
      ) {
        return (
          <Advisory
            messages={[
              answer.simulationError ??
                "Please specify the driver and proposed weekly budget.",
            ]}
          />
        );
      }

      const difference =
        simulation.fundingDifference;

      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-slate-900">
              {simulation.driverName}
            </p>

            <span className="rounded-md bg-sky-50 px-2 py-1 text-[11px] font-medium text-sky-800">
              What-if simulation
            </span>
          </div>

          <Comparison
            label="Weekly budget"
            current={simulation.currentBudget}
            proposed={simulation.proposedBudget}
          />

          <Comparison
            label="Monday wallet top-up"
            current={
              simulation.currentMondayTopUp
            }
            proposed={
              simulation.proposedMondayTopUp
            }
          />

          <Comparison
            label="Total fleet IMPS load"
            current={
              simulation.currentFleetFunding
            }
            proposed={
              simulation.proposedFleetFunding
            }
          />

          <Highlight
            label={
              difference > 0
                ? "Less funding required"
                : difference < 0
                  ? "Additional funding required"
                  : "Change in funding"
            }
            value={money(
              Math.abs(difference)
            )}
            tone={
              difference > 0
                ? "green"
                : "blue"
            }
            description="Estimated impact on the next funding cycle"
          />

          <Advisory
            messages={simulation.warnings}
          />

          {action(
            "Review spending policy",
            "policies",
            "REVIEW_POLICY",
            simulation.driverId,
            simulation.proposedBudget
          )}

          <p className="text-[11px] leading-5 text-slate-500">
            No budget or wallet balance has been
            changed.
          </p>
        </div>
      );
    }

    // ========================================================
    // Offboarding simulation
    // ========================================================

    case "OFFBOARDING_SIMULATION": {
      const simulation = answer.simulation;

      if (
        !simulation ||
        simulation.type !==
          "OFFBOARDING_SIMULATION"
      ) {
        return (
          <Advisory
            messages={[
              answer.simulationError ??
                "Please specify the driver to simulate offboarding.",
            ]}
          />
        );
      }

      return (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-sm font-semibold text-slate-900">
              {simulation.driverName}
            </p>

            <span className="rounded-md bg-sky-50 px-2 py-1 text-[11px] font-medium text-sky-800">
              What-if simulation
            </span>
          </div>

          <Highlight
            label="Potential balance recall"
            value={money(
              simulation.estimatedRecallAmount
            )}
            description={`Destination · ${simulation.destinationAccount}`}
            tone="green"
          />

          <div className="divide-y divide-slate-100">
            <FinancialRow
              label="Current wallet balance"
              value={money(
                simulation.currentWalletBalance
              )}
            />

            <FinancialRow
              label="Pending authorizations"
              value={money(
                simulation
                  .pendingAuthorizationAmount
              )}
            />

            <FinancialRow
              label="Open red flags"
              value={String(
                simulation.unresolvedRedFlags
              )}
              tone="danger"
            />

            <FinancialRow
              label="Outstanding proofs"
              value={String(
                simulation.pendingProofs
              )}
            />

            <FinancialRow
              label="Future top-up avoided"
              value={money(
                simulation.avoidedMondayFunding
              )}
              tone="positive"
            />
          </div>

          <Comparison
            label="Monday IMPS funding"
            current={
              simulation.currentMondayFunding
            }
            proposed={
              simulation.projectedMondayFunding
            }
          />

          <Advisory
            messages={simulation.warnings}
          />

          {action(
            "Review driver offboarding",
            "policies",
            "REVIEW_OFFBOARDING",
            simulation.driverId
          )}

          <p className="text-[11px] leading-5 text-slate-500">
            Simulation only. Payment access remains
            unchanged. Recall is subject to consent
            and settlement checks.
          </p>
        </div>
      );
    }

    // ========================================================
    // Policy recommendations
    // ========================================================

    case "POLICY_RECOMMENDATION": {
      const recommendations =
        mondayRecommendation.recommendations.filter(
          (item) =>
            item.eligible &&
            (!driver ||
              item.driverId === driver.id)
        );

      return (
        <div className="space-y-3">
          {recommendations.map((item) => (
            <div
              key={item.driverId}
              className="rounded-xl border border-slate-200 p-4"
            >
              <p className="text-sm font-semibold text-slate-900">
                {item.driverName}
              </p>

              <FinancialRow
                label="Weekly budget"
                value={money(item.weeklyBudget)}
              />

              {item.historicalWeeklyAverage !==
                null && (
                <FinancialRow
                  label="Recent weekly average"
                  value={money(
                    item.historicalWeeklyAverage
                  )}
                />
              )}

              {item.reasons.map((reason) => (
                <p
                  key={reason}
                  className="mt-2 text-xs leading-5 text-slate-600"
                >
                  {reason}
                </p>
              ))}
            </div>
          ))}

          {action(
            "Review spending rules",
            "policies"
          )}
        </div>
      );
    }

    default:
      return null;
  }
}

// ============================================================
// Copilot voice input
// ============================================================

const COPILOT_RECORDING_LIMIT = 15;

const COPILOT_SAMPLE_RATE = 16000;

type VoiceInputStatus =
  | "IDLE"
  | "REQUESTING"
  | "RECORDING"
  | "TRANSCRIBING";

interface CopilotVoiceProps {
  disabled: boolean;

  onTranscript: (text: string) => void;

  onBusyChange: (busy: boolean) => void;

  onError: (message: string | null) => void;
}

// ============================================================
// Convert browser recording to mono PCM
// ============================================================

async function convertCopilotRecording(
  blob: Blob
): Promise<ArrayBuffer> {
  const encoded = await blob.arrayBuffer();

  const decoder = new OfflineAudioContext(
    1,
    1,
    COPILOT_SAMPLE_RATE
  );

  const decoded =
    await decoder.decodeAudioData(encoded);

  const sampleCount = Math.min(
    decoded.length,
    COPILOT_SAMPLE_RATE *
      COPILOT_RECORDING_LIMIT
  );

  if (sampleCount < 3200) {
    throw new Error(
      "Recording is too short. Please try again."
    );
  }

  const pcm = new ArrayBuffer(
    sampleCount * 2
  );

  const view = new DataView(pcm);

  const channels = Array.from(
    {
      length: decoded.numberOfChannels,
    },
    (_, index) =>
      decoded.getChannelData(index)
  );

  let peak = 0;

  for (
    let index = 0;
    index < sampleCount;
    index++
  ) {
    let sample = 0;

    for (const channel of channels) {
      sample += channel[index] ?? 0;
    }

    sample /= channels.length;

    sample = Math.max(
      -1,
      Math.min(1, sample)
    );

    peak = Math.max(
      peak,
      Math.abs(sample)
    );

    view.setInt16(
      index * 2,
      sample < 0
        ? sample * 32768
        : sample * 32767,
      true
    );
  }

  if (peak < 0.002) {
    throw new Error(
      "No clear audio detected. Please speak closer to the microphone."
    );
  }

  return pcm;
}

// ============================================================
// Microphone component
// ============================================================

function CopilotVoiceInput({
  disabled,
  onTranscript,
  onBusyChange,
  onError,
}: CopilotVoiceProps) {
  const [status, setStatus] =
    useState<VoiceInputStatus>("IDLE");

  const [seconds, setSeconds] =
    useState(0);

  const recorderRef =
    useRef<MediaRecorder | null>(null);

  const streamRef =
    useRef<MediaStream | null>(null);

  const timerRef =
    useRef<number | null>(null);

  const stopTimerRef =
    useRef<number | null>(null);

  const controllerRef =
    useRef<AbortController | null>(null);

  const sessionRef = useRef(0);

  // ==========================================================
  // Release microphone resources
  // ==========================================================

  function releaseResources() {
    if (timerRef.current !== null) {
      window.clearInterval(
        timerRef.current
      );

      timerRef.current = null;
    }

    if (stopTimerRef.current !== null) {
      window.clearTimeout(
        stopTimerRef.current
      );

      stopTimerRef.current = null;
    }

    streamRef.current
      ?.getTracks()
      .forEach((track) => track.stop());

    streamRef.current = null;

    recorderRef.current = null;
  }

  // ==========================================================
  // Cleanup when drawer closes
  // ==========================================================

  useEffect(() => {
    return () => {
      sessionRef.current += 1;

      controllerRef.current?.abort();

      const recorder =
        recorderRef.current;

      if (
        recorder &&
        recorder.state !== "inactive"
      ) {
        recorder.stop();
      }

      releaseResources();
    };
  }, []);

  // ==========================================================
  // Cancel recording or transcription
  // ==========================================================

  function cancelRecording() {
    sessionRef.current += 1;

    controllerRef.current?.abort();

    controllerRef.current = null;

    const recorder =
      recorderRef.current;

    if (
      recorder &&
      recorder.state !== "inactive"
    ) {
      recorder.stop();
    }

    releaseResources();

    setStatus("IDLE");

    setSeconds(0);

    onBusyChange(false);

    onError(null);
  }

  // ==========================================================
  // Submit recording for transcription
  // ==========================================================

  async function transcribe(
    blob: Blob,
    session: number
  ) {
    if (session !== sessionRef.current) {
      return;
    }

    setStatus("TRANSCRIBING");

    const controller =
      new AbortController();

    controllerRef.current = controller;

    const timeout = window.setTimeout(
      () => controller.abort(),
      25000
    );

    let pcm: ArrayBuffer | null = null;

    try {
      pcm = await convertCopilotRecording(
        blob
      );

      if (session !== sessionRef.current) {
        return;
      }

      const response = await fetch(
        "/api/ask-fieldpay",
        {
          method: "POST",

          headers: {
            "Content-Type":
              "application/octet-stream",
          },

          body: pcm,

          signal: controller.signal,

          cache: "no-store",
        }
      );

      const result = (await response.json()) as {
        success: boolean;
        transcript?: string;
        message?: string;
      };

      if (session !== sessionRef.current) {
        return;
      }

      if (
        !response.ok ||
        !result.success ||
        !result.transcript
      ) {
        throw new Error(
          result.message ??
            "Unable to transcribe your question."
        );
      }

      onTranscript(result.transcript);
    } catch (error: unknown) {
      if (session !== sessionRef.current) {
        return;
      }

      if (controller.signal.aborted) {
        onError(
          "Voice transcription timed out. Please retry."
        );
      } else {
        onError(
          error instanceof Error
            ? error.message
            : "Unable to process your recording."
        );
      }
    } finally {
      window.clearTimeout(timeout);

      if (pcm) {
        new Uint8Array(pcm).fill(0);
      }

      if (session === sessionRef.current) {
        controllerRef.current = null;

        setStatus("IDLE");

        setSeconds(0);

        onBusyChange(false);
      }
    }
  }

  // ==========================================================
  // Stop recording
  // ==========================================================

  function stopRecording() {
    const recorder =
      recorderRef.current;

    if (
      recorder &&
      recorder.state === "recording"
    ) {
      recorder.stop();

      setStatus("TRANSCRIBING");
    }
  }

  // ==========================================================
  // Start recording
  // ==========================================================

  async function startRecording() {
    if (
      disabled ||
      status !== "IDLE"
    ) {
      return;
    }

    if (
      !navigator.mediaDevices?.getUserMedia ||
      typeof MediaRecorder === "undefined" ||
      typeof OfflineAudioContext === "undefined"
    ) {
      onError(
        "Voice recording is unavailable in this browser. Please type your question."
      );

      return;
    }

    const session = ++sessionRef.current;

    setStatus("REQUESTING");

    setSeconds(0);

    onBusyChange(true);

    onError(null);

    try {
      const stream =
        await navigator.mediaDevices.getUserMedia(
          {
            audio: {
              channelCount: 1,
              echoCancellation: true,
              noiseSuppression: true,
              autoGainControl: true,
            },
          }
        );

      if (session !== sessionRef.current) {
        stream
          .getTracks()
          .forEach((track) => track.stop());

        return;
      }

      streamRef.current = stream;

      const preferredType = [
        "audio/webm;codecs=opus",
        "audio/mp4",
        "audio/webm",
      ].find((type) =>
        MediaRecorder.isTypeSupported(type)
      );

      const recorder = preferredType
        ? new MediaRecorder(stream, {
            mimeType: preferredType,
          })
        : new MediaRecorder(stream);

      recorderRef.current = recorder;

      const chunks: Blob[] = [];

      recorder.ondataavailable = (
        event
      ) => {
        if (
          event.data.size > 0 &&
          session === sessionRef.current
        ) {
          chunks.push(event.data);
        }
      };

      recorder.onerror = () => {
        if (session !== sessionRef.current) {
          return;
        }

        cancelRecording();

        onError(
          "Recording failed. Please try again."
        );
      };

      recorder.onstop = () => {
        if (session !== sessionRef.current) {
          return;
        }

        releaseResources();

        if (chunks.length === 0) {
          setStatus("IDLE");

          setSeconds(0);

          onBusyChange(false);

          onError(
            "No recording was captured."
          );

          return;
        }

        const blob = new Blob(chunks, {
          type:
            recorder.mimeType ||
            "audio/webm",
        });

        chunks.length = 0;

        void transcribe(blob, session);
      };

      recorder.start();

      setStatus("RECORDING");

      const startedAt = Date.now();

      timerRef.current =
        window.setInterval(() => {
          const elapsed = Math.floor(
            (Date.now() - startedAt) / 1000
          );

          setSeconds(
            Math.min(
              COPILOT_RECORDING_LIMIT,
              elapsed
            )
          );
        }, 250);

      stopTimerRef.current =
        window.setTimeout(() => {
          stopRecording();
        }, COPILOT_RECORDING_LIMIT * 1000);
    } catch (error: unknown) {
      if (session !== sessionRef.current) {
        return;
      }

      releaseResources();

      setStatus("IDLE");

      setSeconds(0);

      onBusyChange(false);

      if (
        error instanceof DOMException &&
        error.name === "NotAllowedError"
      ) {
        onError(
          "Microphone access denied. Allow microphone access or type your question."
        );

        return;
      }

      onError(
        "Unable to access your microphone."
      );
    }
  }

  // ==========================================================
  // Recording state
  // ==========================================================

  if (status === "RECORDING") {
    return (
      <div className="flex items-center gap-2">
        <div className="flex items-center gap-2 rounded-lg bg-rose-50 px-3 py-2">
          <span className="h-2 w-2 animate-pulse rounded-full bg-rose-500" />

          <span
            aria-live="polite"
            className="text-xs font-semibold tabular-nums text-rose-700"
          >
            0:{String(seconds).padStart(
              2,
              "0"
            )}
            {" / 0:15"}
          </span>
        </div>

        <button
          type="button"
          title="Stop and transcribe"
          aria-label="Stop and transcribe"
          onClick={stopRecording}
          className="flex h-9 w-9 items-center justify-center rounded-xl bg-rose-600 text-white transition-colors hover:bg-rose-700"
        >
          <Square
            size={14}
            fill="currentColor"
          />
        </button>

        <button
          type="button"
          title="Cancel recording"
          aria-label="Cancel recording"
          onClick={cancelRecording}
          className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-500 hover:bg-slate-50"
        >
          <X size={17} />
        </button>
      </div>
    );
  }

  // ==========================================================
  // Loading states
  // ==========================================================

  if (
    status === "REQUESTING" ||
    status === "TRANSCRIBING"
  ) {
    return (
      <div className="flex items-center gap-2.5">
        <LoaderCircle
          size={16}
          className="animate-spin text-[#0086BF]"
        />

        <span className="text-xs font-medium text-slate-600">
          {status === "REQUESTING"
            ? "Accessing microphone…"
            : "Transcribing…"}
        </span>

        <button
          type="button"
          aria-label="Cancel voice input"
          onClick={cancelRecording}
          className="rounded-lg p-1.5 text-slate-500 hover:bg-slate-100"
        >
          <X size={15} />
        </button>
      </div>
    );
  }

  // ==========================================================
  // Default microphone button
  // ==========================================================

  return (
    <button
      type="button"
      title="Ask by voice · Up to 15 seconds"
      aria-label="Record a voice question for transcription"
      disabled={disabled}
      onClick={() => void startRecording()}
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-sky-100 bg-[#EFF8FF] text-[#002970] transition-colors hover:border-sky-300 hover:bg-sky-100 disabled:cursor-not-allowed disabled:opacity-40"
    >
      <Mic
        size={18}
        strokeWidth={1.9}
      />
    </button>
  );
}

// ============================================================
// Main Copilot drawer
// ============================================================

export default function FieldPayCopilot() {
  const {
    state,
    ui,
    setOwnerTab,
    setViewMode,
  } = useFieldPay();

  const copilot = useFieldPayCopilot(state);

  const [open, setOpen] = useState(false);

  const [question, setQuestion] =
    useState("");

  const [voiceBusy, setVoiceBusy] =
  useState(false);

const [voiceError, setVoiceError] =
  useState<string | null>(null);

const [voiceTranscribed, setVoiceTranscribed] =
  useState(false);

function handleVoiceTranscript(
  transcript: string
) {
  const existing = question.trim();

  const combined = existing
    ? `${existing} ${transcript}`
    : transcript;

  if (combined.length > 500) {
    setVoiceError(
      "The combined question exceeds 500 characters. Shorten your existing question and record again."
    );

    return;
  }

  setQuestion(combined);

  setVoiceTranscribed(true);

  setVoiceError(null);

  copilot.dismissError();

  window.setTimeout(() => {
    inputRef.current?.focus();
  }, 100);
}

function closeCopilot() {
  setVoiceBusy(false);

  setVoiceError(null);

  setVoiceTranscribed(false);

  setOpen(false);
}

  const [pendingQuestion, setPendingQuestion] =
    useState("");

  const dialogRef =
    useRef<HTMLDialogElement>(null);

  const inputRef =
    useRef<HTMLTextAreaElement>(null);

  const scrollRef =
    useRef<HTMLDivElement>(null);

  const suggestionIcons = [
    CircleAlert,
    Landmark,
    Wallet,
    Fuel,
  ];

  // ==========================================================
  // Native drawer behaviour
  // ==========================================================

  useEffect(() => {
    const dialog = dialogRef.current;

    if (!dialog) {
      return;
    }

    if (open && !dialog.open) {
      dialog.showModal();
    }

    if (!open && dialog.open) {
      dialog.close();
    }

    if (!open) {
      return;
    }

    const previousOverflow =
      document.body.style.overflow;

    document.body.style.overflow = "hidden";

    const timer = window.setTimeout(() => {
      inputRef.current?.focus();
    }, 100);

    return () => {
      document.body.style.overflow =
        previousOverflow;

      window.clearTimeout(timer);
    };
  }, [open]);

  // ==========================================================
  // Scroll to the latest answer
  // ==========================================================

  useEffect(() => {
    if (!open) {
      return;
    }

    const container = scrollRef.current;

    if (!container) {
      return;
    }

    const timer = window.setTimeout(() => {
      const latest =
        container.querySelector(
          "[data-latest-answer='true']"
        );

      if (copilot.isLoading) {
        container.scrollTo({
          top: container.scrollHeight,
          behavior: "smooth",
        });

        return;
      }

      if (latest) {
        latest.scrollIntoView({
          behavior: "smooth",
          block: "start",
        });
      }
    }, 80);

    return () => window.clearTimeout(timer);
  }, [
    open,
    copilot.answers.length,
    copilot.isLoading,
  ]);

  // ==========================================================
  // Submit question
  // ==========================================================

  async function submit(
    suppliedQuestion?: string
  ) {
    const text = (
      suppliedQuestion ?? question
    ).trim();

    if (
  !text ||
  copilot.isLoading ||
  voiceBusy
) {
  return;
}

setVoiceError(null);

setVoiceTranscribed(false);

    setPendingQuestion(text);

    setQuestion("");

    const success =
      await copilot.askQuestion(text);

    if (!success) {
      setQuestion(text);
    }

    setPendingQuestion("");

    inputRef.current?.focus();
  }

  function navigate(
  tab: OwnerTab,
  action?: CopilotNavigationAction,
  driverId?: string | null,
  proposedBudget?: number
) {
  // Mount the destination tab before
  // requesting its review modal.

  flushSync(() => {
    if (ui.viewMode === "driver") {
      setViewMode("owner");
    }

    setOwnerTab(tab);

    setOpen(false);
  });

  if (!action) {
    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });

    return;
  }

  const reviewEvent = new CustomEvent(
    "fieldpay:copilot-review",
    {
      cancelable: true,

      detail: {
        action,
        driverId: driverId ?? null,
        proposedBudget:
          proposedBudget ?? null,
      },
    }
  );

  const handled =
    !window.dispatchEvent(reviewEvent);

  if (!handled) {
    window.scrollTo({
      top: 0,
      behavior: "smooth",
    });
  }
}

  function newConversation() {

    setVoiceError(null);

    setVoiceTranscribed(false);
    copilot.clearConversation();

    setQuestion("");

    setPendingQuestion("");

    inputRef.current?.focus();
  }

  if (ui.viewMode === "driver") {
    return null;
  }

  return (
    <>
      {/* Header trigger */}

      <button
        id="fieldpay-copilot-trigger"
        type="button"
        aria-label="Ask FieldPay AI"
        title="Ask FieldPay AI"
        onClick={() => setOpen(true)}
        className="inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-[10px] border border-[#D4E6F8] bg-[#F0F7FF] px-3 text-[13px] font-semibold whitespace-nowrap text-[#002970] transition-colors hover:border-[#A7D9F8] hover:bg-[#E5F3FF]"
      >
        <Sparkles
          size={16}
          strokeWidth={1.9}
          className="text-[#0079B8]"
        />

        <span className="hidden sm:inline">
          Ask FieldPay AI
        </span>
      </button>

      {/* Right-side drawer */}

      <dialog
        ref={dialogRef}
        aria-labelledby="fieldpay-copilot-title"
        onCancel={closeCopilot}
        onClose={closeCopilot}
        onClick={(event) => {
          if (
            event.target ===
            event.currentTarget
          ) {
            closeCopilot();
          }
        }}
        className="fixed inset-y-0 right-0 left-auto m-0 h-dvh max-h-dvh w-full max-w-[510px] border-0 bg-white p-0 text-slate-900 shadow-2xl backdrop:bg-slate-950/25"
      >
        <div className="flex h-full min-h-0 flex-col">
          {/* Drawer header */}

          <header className="flex shrink-0 items-center justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4">
            <div className="flex items-center gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-50 text-[#002970]">
                <Sparkles size={20} />
              </div>

              <div>
                <h2
                  id="fieldpay-copilot-title"
                  className="text-base font-semibold tracking-[-0.025em]"
                >
                  Ask FieldPay AI
                </h2>

                <div className="mt-1 flex items-center gap-1.5">
                  <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />

                  <span className="text-xs text-slate-500">
                    Connected to fleet data
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-1">
              <button
                type="button"
                title="New conversation"
                aria-label="New conversation"
                disabled={copilot.isLoading || voiceBusy}
                onClick={newConversation}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 disabled:opacity-40"
              >
                <MessageSquarePlus size={18} />
              </button>

              <button
                type="button"
                aria-label="Close assistant"
                onClick={closeCopilot}
                className="flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
              >
                <X size={19} />
              </button>
            </div>
          </header>

          {/* Conversation area */}

          <div
            ref={scrollRef}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-[#F8FAFC] px-5 py-6"
          >
            {/* Welcome screen */}

            {!copilot.hasConversation &&
              !copilot.isLoading && (
                <div>
                  <div className="mb-7">
                    <p className="text-xs font-medium text-slate-500">
                      {state.merchant.businessName}
                    </p>

                    <h3 className="mt-3 text-[25px] leading-8 font-semibold tracking-[-0.04em] text-slate-900">
                      What would you like
                      <br />
                      to review?
                    </h3>

                    <p className="mt-2 max-w-[355px] text-sm leading-6 text-slate-500">
                      Ask about driver expenses,
                      wallet balances, fuel costs
                      or your next funding cycle.
                    </p>
                  </div>

                  <p className="mb-3 text-[11px] font-semibold tracking-[0.09em] text-slate-500 uppercase">
                    Suggested questions
                  </p>

                  <div className="space-y-2.5">
                    {copilot.suggestions.map(
                      (suggestion, index) => {
                        const Icon =
                          suggestionIcons[index] ??
                          Sparkles;

                        return (
                          <button
                            key={suggestion.id}
                            type="button"
                            onClick={() =>
                              void submit(
                                suggestion.question
                              )
                            }
                            className="group flex w-full items-center gap-3 rounded-xl border border-slate-200 bg-white p-4 text-left transition-all hover:border-sky-300 hover:shadow-sm"
                          >
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-slate-50 text-[#002970] group-hover:bg-sky-50">
                              <Icon
                                size={17}
                                strokeWidth={1.8}
                              />
                            </div>

                            <span className="flex-1 text-[13px] leading-5 font-medium text-slate-800">
                              {suggestion.label}
                            </span>

                            <ChevronRight
                              size={16}
                              className="shrink-0 text-slate-400"
                            />
                          </button>
                        );
                      }
                    )}
                  </div>

                  <div className="mt-6 rounded-xl border border-slate-200 bg-white p-4">
                    <div className="flex items-center gap-2">
                      <BotMessageSquare
                        size={16}
                        className="text-[#002970]"
                      />

                      <p className="text-[13px] font-semibold text-slate-800">
                        Try a what-if scenario
                      </p>
                    </div>

                    <button
                      type="button"
                      onClick={() =>
                        void submit(
                          "What if I reduce Ramesh Yadav's weekly budget by 20%?"
                        )
                      }
                      className="mt-2 text-left text-[13px] leading-5 text-slate-500 hover:text-[#002970]"
                    >
                      “What if I reduce Ramesh&apos;s
                      weekly budget by 20%?”
                    </button>

                    <p className="mt-3 text-[11px] leading-5 text-slate-400">
                      Explore financial impact
                      without changing real
                      wallet settings.
                    </p>
                  </div>
                </div>
              )}

            {/* Previous conversations */}

            <div
              className="space-y-7"
              aria-live="polite"
            >
              {copilot.answers.map(
                (answer, index) => {
                  const latest =
                    index ===
                    copilot.answers.length - 1;

                  return (
                    <article
                      key={answer.id}
                      data-latest-answer={
                        latest
                          ? "true"
                          : "false"
                      }
                      className="scroll-mt-5"
                    >
                      {/* Owner question */}

                      <div className="mb-4 flex justify-end">
                        <div className="max-w-[88%] rounded-2xl rounded-tr-md bg-[#002970] px-4 py-3 text-[13px] leading-6 break-words text-white">
                          {answer.question}
                        </div>
                      </div>

                      {/* Assistant response */}

                      <div className="rounded-2xl rounded-tl-md border border-slate-200 bg-white p-4">
                        <div className="mb-3 flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <Sparkles
                              size={15}
                              className="text-[#0086BF]"
                            />

                            <span className="text-[13px] font-semibold text-[#002970]">
                              FieldPay AI
                            </span>
                          </div>

                          <span className="text-[11px] text-slate-400">
                            {new Date(
                              answer.createdAt
                            ).toLocaleTimeString(
                              "en-IN",
                              {
                                hour: "2-digit",
                                minute: "2-digit",
                                timeZone:
                                  "Asia/Kolkata",
                              }
                            )}
                          </span>
                        </div>

                        {answer.source ===
                          "CALCULATED_INSIGHT" && (
                          <div className="mb-3 inline-flex rounded-md bg-amber-50 px-2 py-1 text-[11px] font-medium text-amber-700">
                            Calculated insight ·
                            AI unavailable
                          </div>
                        )}

                        <p className="text-[13px] leading-6 break-words text-slate-700">
                          {answer.content}
                        </p>

                        {answer.intelligence && (
                          <div className="mt-4 space-y-5">
                            {answer.cards.map(
                              (card) => (
                                <InsightCard
                                  key={card}
                                  card={card}
                                  answer={answer}
                                  navigate={
                                    navigate
                                  }
                                />
                              )
                            )}
                          </div>
                        )}

                        {answer.intelligence && (
                          <p className="mt-4 border-t border-slate-100 pt-3 text-[11px] text-slate-400">
                            Based on fleet data at{" "}
                            {new Date(
                              answer.intelligence
                                .capturedAt
                            ).toLocaleTimeString(
                              "en-IN",
                              {
                                hour: "2-digit",
                                minute: "2-digit",
                                timeZone:
                                  "Asia/Kolkata",
                              }
                            )}
                          </p>
                        )}
                      </div>

                      {/* Follow-up suggestions */}

                      {latest &&
                        !copilot.isLoading &&
                        answer.suggestedFollowUps
                          .length > 0 && (
                          <div className="mt-3 flex flex-wrap gap-2">
                            {answer.suggestedFollowUps.map(
                              (followUp) => (
                                <button
                                  key={followUp}
                                  type="button"
                                  onClick={() =>
                                    void submit(
                                      followUp
                                    )
                                  }
                                  className="rounded-full border border-slate-200 bg-white px-3 py-2 text-left text-xs font-medium text-[#002970] transition-colors hover:border-sky-300 hover:bg-sky-50"
                                >
                                  {followUp}
                                </button>
                              )
                            )}
                          </div>
                        )}
                    </article>
                  );
                }
              )}
            </div>

            {/* Loading */}

            {copilot.isLoading && (
              <div className="mt-5 space-y-4">
                <div className="flex justify-end">
                  <div className="max-w-[88%] rounded-2xl rounded-tr-md bg-[#002970] px-4 py-3 text-[13px] leading-6 break-words text-white">
                    {pendingQuestion}
                  </div>
                </div>

                <div className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
                  <LoaderCircle
                    size={18}
                    className="animate-spin text-[#0086BF]"
                  />

                  <span className="flex-1 text-[13px] text-slate-500">
                    Reviewing your fleet data…
                  </span>

                  <button
                    type="button"
                    onClick={
                      copilot.cancelRequest
                    }
                    className="text-xs font-medium text-slate-500 hover:text-slate-900"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {/* Error */}

            {copilot.error && (
              <div
                role="alert"
                className="mt-4 flex items-start gap-2 rounded-xl border border-rose-100 bg-rose-50 p-3"
              >
                <CircleAlert
                  size={16}
                  className="mt-0.5 shrink-0 text-rose-600"
                />

                <p className="flex-1 text-xs leading-5 text-rose-800">
                  {copilot.error}
                </p>

                <button
                  type="button"
                  aria-label="Dismiss error"
                  onClick={
                    copilot.dismissError
                  }
                >
                  <X
                    size={15}
                    className="text-rose-600"
                  />
                </button>
              </div>
            )}
          </div>

          {/* Composer */}

          <footer className="shrink-0 border-t border-slate-200 bg-white px-5 pt-4 pb-5">
            {copilot.limitReached && (
              <p className="mb-3 rounded-lg bg-amber-50 p-3 text-xs leading-5 text-amber-800">
                Monthly AI allowance reached.
                Quick calculated insights remain
                available.
              </p>
            )}

            {/* Voice feedback */}

{voiceError && (
  <div
    role="alert"
    className="mb-3 flex items-start gap-2 rounded-xl border border-rose-100 bg-rose-50 p-3"
  >
    <CircleAlert
      size={15}
      className="mt-0.5 shrink-0 text-rose-600"
    />

    <p className="flex-1 text-xs leading-5 text-rose-800">
      {voiceError}
    </p>

    <button
      type="button"
      aria-label="Dismiss voice error"
      onClick={() => setVoiceError(null)}
    >
      <X
        size={14}
        className="text-rose-600"
      />
    </button>
  </div>
)}

{voiceTranscribed &&
  !voiceBusy &&
  !voiceError &&
  question.trim() && (
    <div className="mb-2.5 flex items-center gap-1.5">
      <CircleCheck
        size={14}
        className="text-emerald-600"
      />

      <p className="text-xs text-emerald-700">
        Voice transcribed. Review or edit
        before sending.
      </p>
    </div>
  )}

            <div className="rounded-2xl border border-slate-200 bg-white p-3 transition-colors focus-within:border-sky-400 focus-within:ring-2 focus-within:ring-sky-50">
              <textarea
                ref={inputRef}
                rows={2}
                maxLength={500}
                disabled={copilot.isLoading || voiceBusy}
                value={question}
                onChange={(event) =>
                  setQuestion(
                    event.target.value
                  )
                }
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" &&
                    !event.shiftKey &&
                    !event.nativeEvent
                      .isComposing
                  ) {
                    event.preventDefault();

                    void submit();
                  }
                }}
                aria-label="Ask a fleet finance question"
                placeholder="Type or speak your question…"
                className="w-full resize-none appearance-none border-0 bg-transparent p-0 text-sm leading-6 text-slate-900 shadow-none outline-none ring-0 placeholder:text-slate-400 focus:border-0 focus:shadow-none focus:outline-none focus:ring-0 focus-visible:outline-none focus-visible:ring-0"
              />

              <div className="mt-2 flex items-center justify-between gap-2">
                {!voiceBusy && (
                  <span className="text-[11px] leading-4 text-slate-400">
                    English · हिंदी · Hinglish · मराठी
                  </span>
                )}

                <div
                  className={
                    voiceBusy
                      ? "flex w-full items-center"
                      : "flex shrink-0 items-center gap-2"
                  }
                >
                  {open && (
                    <CopilotVoiceInput
                      disabled={
                        copilot.isLoading ||
                        copilot.limitReached
                      }
                      onTranscript={
                        handleVoiceTranscript
                      }
                      onBusyChange={setVoiceBusy}
                      onError={setVoiceError}
                    />
                  )}

                  {!voiceBusy && (
                    <button
                      type="button"
                      aria-label="Send question"
                      disabled={
                        !question.trim() ||
                        copilot.isLoading
                      }
                      onClick={() => void submit()}
                      className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#002970] text-white transition-colors hover:bg-[#003B91] disabled:cursor-not-allowed disabled:bg-slate-200 disabled:text-slate-400"
                    >
                      <ArrowUp
                        size={18}
                        strokeWidth={2.2}
                      />
                    </button>
                  )}
                </div>
              </div>

              {voiceBusy && (
                <p className="mt-2 text-[11px] leading-4 text-slate-500">
                  Audio is sent for transcription when
                  recording stops. Cancel to discard.
                </p>
              )}
            </div>

            <div className="mt-3 flex items-center justify-between gap-3">
              <span className="text-[11px] text-slate-500">
                {copilot.usage
                  ? `${copilot.usage.remaining} of ${copilot.usage.limit} AI questions left`
                  : "Checking monthly allowance…"}
              </span>

              <span className="text-[11px] text-slate-400">
                {copilot.usage &&
                  `Resets ${copilot.usage.resetLabel}`}
              </span>
            </div>

            {copilot.usage && (
              <div className="mt-2 h-1 overflow-hidden rounded-full bg-slate-100">
                <div
                  className={`h-full rounded-full transition-all ${
                    copilot.usage.remaining <=
                    5
                      ? "bg-amber-400"
                      : "bg-[#00BAF2]"
                  }`}
                  style={{
                    width: `${
                      (copilot.usage.remaining /
                        copilot.usage.limit) *
                      100
                    }%`,
                  }}
                />
              </div>
            )}
          </footer>
        </div>
      </dialog>
    </>
  );
}