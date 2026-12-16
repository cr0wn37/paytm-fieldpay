import {
  describe,
  expect,
  it,
} from "vitest";

import { createInitialState } from "../lib/seedData";

import {
  getRecentTrips,
  getVehicleTrips,
  calculateTotalDistance,
  calculateTotalDieselSpend,
  calculateCostPerKm,
  calculateCostPer100Km,
  getPeerVehicles,
  calculatePeerAverage,
  classifyFuelDrift,
  analyzeFleetFuel,
  getFlaggedVehicles,
  buildTripContext,
} from "../lib/fuelAnalytics";

import {
  calculateDrift,
  toPaise,
} from "../lib/utils";

import {
  calculateHistoricalFleetTotals,
} from "../lib/seedHistory";

// ============================================================
// Test Configuration
// ============================================================

const REFERENCE = "2026-12-16T08:45:00.000Z";

// ============================================================
// Trip History Tests
// ============================================================

describe("Fleet trip history", () => {
  it("returns 30 completed days for five vehicles", () => {
    const state = createInitialState(REFERENCE);

    const trips = getRecentTrips(
      state.trips,
      REFERENCE
    );

    expect(trips).toHaveLength(150);
  });

  it("returns 30 trips for Ramesh's vehicle", () => {
    const state = createInitialState(REFERENCE);

    const trips = getVehicleTrips(
      state.trips,
      "VEH-003"
    );

    expect(trips).toHaveLength(30);
  });

  it("returns seven completed days per vehicle", () => {
    const state = createInitialState(REFERENCE);

    const trips = getRecentTrips(
      state.trips,
      REFERENCE,
      7
    );

    expect(trips).toHaveLength(35);
  });

  it("maintains continuous odometer readings", () => {
    const state = createInitialState(REFERENCE);

    for (const vehicle of state.vehicles) {
      const trips = getVehicleTrips(
        state.trips,
        vehicle.id
      );

      for (
        let index = 1;
        index < trips.length;
        index++
      ) {
        expect(
          trips[index].openingOdometerKm
        ).toBe(
          trips[index - 1].closingOdometerKm
        );
      }

      expect(
        trips[trips.length - 1].closingOdometerKm
      ).toBe(vehicle.currentOdometerKm);
    }
  });
});

// ============================================================
// Fuel Cost Calculations
// ============================================================

describe("Vehicle fuel calculations", () => {
  it("calculates Ramesh's total distance", () => {
    const state = createInitialState(REFERENCE);

    const trips = getVehicleTrips(
      state.trips,
      "VEH-003"
    );

    expect(calculateTotalDistance(trips)).toBe(
      3300
    );
  });

  it("calculates Ramesh's total diesel spend", () => {
    const state = createInitialState(REFERENCE);

    const trips = getVehicleTrips(
      state.trips,
      "VEH-003"
    );

    expect(
      calculateTotalDieselSpend(trips)
    ).toBe(toPaise(39930));
  });

  it("calculates ₹12.10 per kilometre for Ramesh", () => {
    const state = createInitialState(REFERENCE);

    const trips = getVehicleTrips(
      state.trips,
      "VEH-003"
    );

    expect(calculateCostPerKm(trips)).toBe(
      toPaise(12.1)
    );
  });

  it("calculates ₹1,210 per 100 kilometres", () => {
    const state = createInitialState(REFERENCE);

    const trips = getVehicleTrips(
      state.trips,
      "VEH-003"
    );

    expect(calculateCostPer100Km(trips)).toBe(
      toPaise(1210)
    );
  });

  it("calculates correct fuel costs for all vans", () => {
    const state = createInitialState(REFERENCE);

    const analytics = analyzeFleetFuel(
      state,
      REFERENCE
    );

    expect(
      analytics.map((item) => item.averageCostPerKm)
    ).toEqual([
      toPaise(7.6),
      toPaise(9.4),
      toPaise(12.1),
      toPaise(9.3),
      toPaise(13),
    ]);
  });

  it("handles missing trip data safely", () => {
    expect(calculateCostPerKm([])).toBeNull();

    expect(calculateCostPer100Km([])).toBeNull();

    expect(calculateTotalDistance([])).toBe(0);
  });
});

// ============================================================
// Peer Vehicle Comparison
// ============================================================

describe("Peer vehicle comparison", () => {
  it("compares Ramesh with the other Bolero Pickups", () => {
    const state = createInitialState(REFERENCE);

    const peers = getPeerVehicles(
      state.vehicles[2],
      state.vehicles
    );

    expect(peers).toHaveLength(2);

    expect(
      peers.map((vehicle) => vehicle.id)
    ).toEqual([
      "VEH-002",
      "VEH-004",
    ]);
  });

  it("excludes Tata Ace and Eicher from Bolero peers", () => {
    const state = createInitialState(REFERENCE);

    const peers = getPeerVehicles(
      state.vehicles[2],
      state.vehicles
    );

    expect(
      peers.every(
        (vehicle) =>
          vehicle.vehicleClass === "BOLERO_PICKUP"
      )
    ).toBe(true);
  });

  it("calculates the peer average as ₹9.35/km", () => {
    const state = createInitialState(REFERENCE);

    const average = calculatePeerAverage(
      state.vehicles[2],
      state.vehicles,
      state.trips
    );

    expect(average).toBe(toPaise(9.35));
  });

  it("returns null when no comparable peers exist", () => {
    const state = createInitialState(REFERENCE);

    const average = calculatePeerAverage(
      state.vehicles[0],
      state.vehicles,
      state.trips
    );

    expect(average).toBeNull();
  });
});

// ============================================================
// Fuel Drift Detection
// ============================================================

describe("Multi-trip fuel drift detection", () => {
  it("calculates approximately 29.4% fuel drift", () => {
    const drift = calculateDrift(
      toPaise(12.1),
      toPaise(9.35)
    );

    expect(drift).toBeCloseTo(29.4118, 3);
  });

  it("flags only Ramesh's vehicle", () => {
    const state = createInitialState(REFERENCE);

    const flagged = getFlaggedVehicles(
      state,
      REFERENCE
    );

    expect(flagged).toHaveLength(1);

    expect(flagged[0].vehicleId).toBe(
      "VEH-003"
    );

    expect(flagged[0].driverId).toBe(
      "DRV-003"
    );

    expect(flagged[0].vehicleNumber).toBe(
      "MH-04-DK-4821"
    );
  });

  it("classifies normal fuel spending", () => {
    expect(classifyFuelDrift(8)).toBe(
      "NORMAL"
    );
  });

  it("classifies moderately elevated spending", () => {
    expect(classifyFuelDrift(18)).toBe(
      "ELEVATED"
    );
  });

  it("does not flag exactly 25% drift as Red", () => {
    expect(classifyFuelDrift(25)).toBe(
      "ELEVATED"
    );
  });

  it("flags spending above 25% drift", () => {
    expect(classifyFuelDrift(25.01)).toBe(
      "FLAGGED"
    );
  });

  it("handles insufficient historical data", () => {
    expect(classifyFuelDrift(null)).toBe(
      "INSUFFICIENT_DATA"
    );
  });

  it("handles a zero baseline safely", () => {
    expect(calculateDrift(1200, 0)).toBeNull();
  });

  it("detects progressively increasing fuel costs", () => {
    const state = createInitialState(REFERENCE);

    const trips = getVehicleTrips(
      state.trips,
      "VEH-003"
    );

    const firstWeek = calculateCostPerKm(
      trips.slice(0, 7)
    );

    const lastWeek = calculateCostPerKm(
      trips.slice(-7)
    );

    expect(firstWeek).not.toBeNull();

    expect(lastWeek).not.toBeNull();

    expect(lastWeek ?? 0).toBeGreaterThan(
      firstWeek ?? 0
    );
  });
});

// ============================================================
// Trip Context Integration
// ============================================================

describe("AI trip context", () => {
  it("builds vehicle context for expense verification", () => {
    const state = createInitialState(REFERENCE);

    const transaction = state.transactions.find(
      (item) => item.id === "TXN-1011"
    );

    if (!transaction) {
      throw new Error("Test transaction missing.");
    }

    const context = buildTripContext(
      state,
      transaction
    );

    expect(context.vehicleId).toBe(
      "VEH-003"
    );

    expect(context.vehicleClass).toBe(
      "BOLERO_PICKUP"
    );

    expect(context.expectedCostPerKm).toBe(
      toPaise(9.5)
    );

    expect(
      context.peerAverageCostPerKm
    ).not.toBeNull();
  });

  it("calculates distance using a new odometer reading", () => {
    const state = createInitialState(REFERENCE);

    const transaction = state.transactions.find(
      (item) => item.id === "TXN-1011"
    );

    if (!transaction) {
      throw new Error("Test transaction missing.");
    }

    const previous = buildTripContext(
      state,
      transaction
    );

    if (previous.previousOdometerKm === null) {
      throw new Error(
        "Previous odometer reading missing."
      );
    }

    const context = buildTripContext(
      state,
      transaction,
      previous.previousOdometerKm + 250
    );

    expect(
      context.distanceSinceLastFillKm
    ).toBe(250);
  });
});

// ============================================================
// Fleet Expense Reconciliation
// ============================================================

describe("Historical expense reconciliation", () => {
  it("preserves total fleet diesel expenditure", () => {
    const state = createInitialState(REFERENCE);

    const totals = calculateHistoricalFleetTotals(
      state.fleetHistory
    );

    expect(totals.dieselSpend).toBe(
      toPaise(184560)
    );
  });

  it("links every seeded transaction exactly once", () => {
    const state = createInitialState(REFERENCE);

    const linkedIds = state.fleetHistory.flatMap(
      (record) => record.includedTransactionIds
    );

    expect(linkedIds).toHaveLength(12);

    expect(new Set(linkedIds).size).toBe(12);
  });

  it("preserves the original 30-day expense total", () => {
    const state = createInitialState(REFERENCE);

    const totals = calculateHistoricalFleetTotals(
      state.fleetHistory
    );

    expect(totals.totalSpend).toBe(
      toPaise(250000)
    );
  });
});