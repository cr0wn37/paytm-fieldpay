import type {
  FieldPayState,
  Vehicle,
  TripRecord,
  TripContext,
  VehicleFuelAnalytics,
  Transaction,
  ISODateTime,
  Money,
} from "./types";

import {
  VEHICLE_FUEL_BASELINES,
  VERIFICATION_RULES,
} from "./constants";

import {
  calculateDrift,
  formatCurrency,
  formatPercentage,
  getISTDate,
  addDays,
  nowISO,
  sumMoney,
} from "./utils";

// ============================================================
// Trip History Filtering
// ============================================================

export function getRecentTrips(
  trips: TripRecord[],
  reference: ISODateTime = nowISO(),
  days: number = VERIFICATION_RULES.FUEL_ANALYSIS_DAYS
): TripRecord[] {
  const startDate = getISTDate(
    addDays(reference, -days)
  );

  const endDate = getISTDate(reference);

  return trips.filter(
    (trip) =>
      trip.date >= startDate &&
      trip.date < endDate
  );
}

export function getVehicleTrips(
  trips: TripRecord[],
  vehicleId: string
): TripRecord[] {
  return trips
    .filter(
      (trip) => trip.vehicleId === vehicleId
    )
    .sort(
      (first, second) =>
        first.date.localeCompare(second.date)
    );
}

// ============================================================
// Distance & Fuel Calculations
// ============================================================

export function calculateTotalDistance(
  trips: TripRecord[]
): number {
  return trips.reduce(
    (total, trip) => total + trip.distanceKm,
    0
  );
}

export function calculateTotalDieselSpend(
  trips: TripRecord[]
): Money {
  return sumMoney(
    trips.map((trip) => trip.dieselSpend)
  );
}

export function calculateCostPerKm(
  trips: TripRecord[]
): Money | null {
  const distance = calculateTotalDistance(trips);

  if (distance <= 0) {
    return null;
  }

  return Math.round(
    calculateTotalDieselSpend(trips) / distance
  );
}

export function calculateCostPer100Km(
  trips: TripRecord[]
): Money | null {
  const distance = calculateTotalDistance(trips);

  if (distance <= 0) {
    return null;
  }

  return Math.round(
    (calculateTotalDieselSpend(trips) * 100) /
      distance
  );
}

// ============================================================
// Comparable Peer Vehicles
// ============================================================

export function getPeerVehicles(
  vehicle: Vehicle,
  vehicles: Vehicle[]
): Vehicle[] {
  return vehicles.filter(
    (candidate) =>
      candidate.id !== vehicle.id &&
      candidate.isActive &&
      candidate.vehicleClass ===
        vehicle.vehicleClass &&
      candidate.routeCities.some((city) =>
        vehicle.routeCities.includes(city)
      )
  );
}

export function calculatePeerAverage(
  vehicle: Vehicle,
  vehicles: Vehicle[],
  trips: TripRecord[]
): Money | null {
  const peers = getPeerVehicles(
    vehicle,
    vehicles
  );

  if (peers.length === 0) {
    return null;
  }

  const peerIds = new Set(
    peers.map((peer) => peer.id)
  );

  const peerTrips = trips.filter(
    (trip) => peerIds.has(trip.vehicleId)
  );

  return calculateCostPerKm(peerTrips);
}

// ============================================================
// Fuel Drift Classification
// ============================================================

export function classifyFuelDrift(
  driftPercentage: number | null
): VehicleFuelAnalytics["status"] {
  if (driftPercentage === null) {
    return "INSUFFICIENT_DATA";
  }

  if (
    driftPercentage >
    VERIFICATION_RULES.FUEL_DRIFT_THRESHOLD_PERCENT
  ) {
    return "FLAGGED";
  }

  if (
    driftPercentage >
    VERIFICATION_RULES.FUEL_WARNING_THRESHOLD_PERCENT
  ) {
    return "ELEVATED";
  }

  return "NORMAL";
}

// ============================================================
// Individual Vehicle Analytics
// ============================================================

export function analyzeVehicleFuel(
  vehicle: Vehicle,
  vehicles: Vehicle[],
  trips: TripRecord[],
  driverId: string,
  reference: ISODateTime = nowISO()
): VehicleFuelAnalytics {
  const recentTrips = getRecentTrips(
    trips,
    reference
  );

  const vehicleTrips = getVehicleTrips(
    recentTrips,
    vehicle.id
  );

  const totalDistanceKm =
    calculateTotalDistance(vehicleTrips);

  const totalDieselSpend =
    calculateTotalDieselSpend(vehicleTrips);

  const averageCostPerKm =
    calculateCostPerKm(vehicleTrips);

  const averageCostPer100Km =
    calculateCostPer100Km(vehicleTrips);

  const baselineCostPerKm =
    VEHICLE_FUEL_BASELINES[vehicle.vehicleClass];

  const peerAverageCostPerKm =
    calculatePeerAverage(
      vehicle,
      vehicles,
      recentTrips
    );

  const comparisonBaseline =
    peerAverageCostPerKm ?? baselineCostPerKm;

  const driftPercentage =
    averageCostPerKm === null
      ? null
      : calculateDrift(
          averageCostPerKm,
          comparisonBaseline
        );

  const status = classifyFuelDrift(
    driftPercentage
  );

  const comparisonLabel =
    peerAverageCostPerKm !== null
      ? "comparable fleet vehicles"
      : "the vehicle-class baseline";

  let explanation = "";

  if (
    averageCostPerKm === null ||
    driftPercentage === null
  ) {
    explanation =
      "Insufficient trip history for fuel analysis.";
  } else if (status === "FLAGGED") {
    explanation =
      `Fuel cost is ${formatCurrency(
        averageCostPerKm,
        true
      )}/km, ${formatPercentage(
        driftPercentage
      )} above ${comparisonLabel}. Review recent fills and vehicle condition.`;
  } else if (status === "ELEVATED") {
    explanation =
      `Fuel cost is ${formatPercentage(
        driftPercentage
      )} above ${comparisonLabel}. Monitor upcoming trips.`;
  } else {
    explanation =
      `Fuel cost of ${formatCurrency(
        averageCostPerKm,
        true
      )}/km is within the expected range.`;
  }

  return {
    vehicleId: vehicle.id,
    driverId,

    vehicleNumber: vehicle.vehicleNumber,
    vehicleModel: vehicle.model,
    fleetNumber: vehicle.fleetNumber,

    totalDistanceKm,
    totalDieselSpend,

    averageCostPerKm: averageCostPerKm ?? 0,

    averageCostPer100Km:
      averageCostPer100Km ?? 0,

    baselineCostPerKm,
    peerAverageCostPerKm,

    driftPercentage,
    status,
    explanation,
  };
}

// ============================================================
// Complete Fleet Analytics
// ============================================================

export function analyzeFleetFuel(
  state: FieldPayState,
  reference: ISODateTime = nowISO()
): VehicleFuelAnalytics[] {
  return state.vehicles
    .filter((vehicle) => vehicle.isActive)
    .map((vehicle) => {
      const driver = state.drivers.find(
        (item) => item.vehicleId === vehicle.id
      );

      if (!driver) {
        throw new Error(
          `Driver missing for ${vehicle.vehicleNumber}`
        );
      }

      return analyzeVehicleFuel(
        vehicle,
        state.vehicles,
        state.trips,
        driver.id,
        reference
      );
    })
    .sort(
      (first, second) =>
        first.fleetNumber - second.fleetNumber
    );
}

// ============================================================
// Flagged Vehicles
// ============================================================

export function getFlaggedVehicles(
  state: FieldPayState,
  reference: ISODateTime = nowISO()
): VehicleFuelAnalytics[] {
  return analyzeFleetFuel(
    state,
    reference
  ).filter(
    (vehicle) => vehicle.status === "FLAGGED"
  );
}

// ============================================================
// Recent Diesel Transactions
// ============================================================

export function getRecentFuelTransactions(
  transactions: Transaction[],
  vehicleId: string,
  reference: ISODateTime = nowISO()
): Transaction[] {
  const cutoff = new Date(
    addDays(
      reference,
      -VERIFICATION_RULES.RECENT_FILL_WINDOW_DAYS
    )
  ).getTime();

  const end = new Date(reference).getTime();

  return transactions
    .filter((transaction) => {
      const timestamp = new Date(
        transaction.transactionTime
      ).getTime();

      return (
        transaction.vehicleId === vehicleId &&
        transaction.category === "diesel" &&
        timestamp >= cutoff &&
        timestamp <= end
      );
    })
    .sort(
      (first, second) =>
        new Date(
          second.transactionTime
        ).getTime() -
        new Date(
          first.transactionTime
        ).getTime()
    );
}

// ============================================================
// Recent Abnormal Fill Count
// ============================================================

export function countHighFuelFills(
  transactions: Transaction[]
): number {
  return transactions.filter((transaction) =>
    transaction.verification?.checks.some(
      (check) =>
        check.status === "FAIL" &&
        (
          check.code === "FUEL_QUANTITY" ||
          check.code === "CORRIDOR_BASELINE"
        )
    )
  ).length;
}

// ============================================================
// Previous Odometer Reading
// ============================================================

export function getPreviousOdometerReading(
  transactions: Transaction[],
  vehicleId: string,
  reference: ISODateTime
): number | null {
  const referenceTime = new Date(
    reference
  ).getTime();

  const previousTransactions = transactions
    .filter(
      (transaction) =>
        transaction.vehicleId === vehicleId &&
        transaction.category === "diesel" &&
        transaction.status === "VERIFIED" &&
        transaction.evidence?.odometerReading != null &&
        new Date(
          transaction.transactionTime
        ).getTime() < referenceTime
    )
    .sort(
      (first, second) =>
        new Date(
          second.transactionTime
        ).getTime() -
        new Date(
          first.transactionTime
        ).getTime()
    );

  return (
    previousTransactions[0]?.evidence
      ?.odometerReading ?? null
  );
}

// ============================================================
// Build Trip Context For AI Verification
// ============================================================

export function buildTripContext(
  state: FieldPayState,
  transaction: Transaction,
  currentOdometer: number | null = null
): TripContext {
  const vehicle = state.vehicles.find(
    (item) => item.id === transaction.vehicleId
  );

  if (!vehicle) {
    throw new Error("Vehicle not found.");
  }

  const analytics = analyzeVehicleFuel(
    vehicle,
    state.vehicles,
    state.trips,
    transaction.driverId,
    transaction.transactionTime
  );

  const previousTransactions =
    state.transactions.filter(
      (item) => item.id !== transaction.id
    );

  const recentFills = getRecentFuelTransactions(
    previousTransactions,
    vehicle.id,
    transaction.transactionTime
  );

  const previousOdometer =
    getPreviousOdometerReading(
      previousTransactions,
      vehicle.id,
      transaction.transactionTime
    );

  const distanceSinceLastFillKm =
    currentOdometer !== null &&
    previousOdometer !== null &&
    currentOdometer > previousOdometer
      ? currentOdometer - previousOdometer
      : null;

  return {
    vehicleId: vehicle.id,

    vehicleClass: vehicle.vehicleClass,
    vehicleModel: vehicle.model,

    route: vehicle.route,

    distanceSinceLastFillKm,

    previousOdometerKm: previousOdometer,

    expectedCostPerKm:
      analytics.baselineCostPerKm,

    peerAverageCostPerKm:
      analytics.peerAverageCostPerKm,

    recentFuelFillCount: recentFills.length,

    recentHighFillCount:
      countHighFuelFills(recentFills),

    historicalDriftPercentage:
      analytics.driftPercentage,
  };
}