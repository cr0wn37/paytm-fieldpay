import type {
  Driver,
  Vehicle,
  TripRecord,
  FleetHistoryRecord,
  ISODateTime,
  Money,
} from "./types";

import { DEMO_CONFIG } from "./constants";

import {
  addDays,
  getISTDate,
  nowISO,
  toPaise,
  sumMoney,
} from "./utils";

// ============================================================
// Historical Fleet Configuration
// ============================================================

interface VehicleHistoryConfig {
  vehicleId: string;

  totalDistanceKm: number;
  averageCostPerKm: number;

  dieselPricePerLitre: number;

  monthlyTyresSpares: number;
  monthlyRepairs: number;
  monthlyBhatta: number;

  sparesDays: number[];
  repairDays: number[];
}

const VEHICLE_HISTORY_CONFIGS: VehicleHistoryConfig[] = [
  {
    vehicleId: "VEH-001",

    totalDistanceKm: 2700,
    averageCostPerKm: 7.6,

    dieselPricePerLitre: 90,

    monthlyTyresSpares: 2800,
    monthlyRepairs: 1650,
    monthlyBhatta: 6300,

    sparesDays: [7, 22],
    repairDays: [12, 26],
  },

  {
    vehicleId: "VEH-002",

    totalDistanceKm: 3300,
    averageCostPerKm: 9.4,

    dieselPricePerLitre: 90,

    monthlyTyresSpares: 4300,
    monthlyRepairs: 1950,
    monthlyBhatta: 7200,

    sparesDays: [10, 27],
    repairDays: [8, 21],
  },

  {
    vehicleId: "VEH-003",

    totalDistanceKm: 3300,
    averageCostPerKm: 12.1,

    dieselPricePerLitre: 90,

    monthlyTyresSpares: 4200,
    monthlyRepairs: 2450,
    monthlyBhatta: 7500,

    sparesDays: [16],
    repairDays: [11, 28],
  },

  {
    vehicleId: "VEH-004",

    totalDistanceKm: 3300,
    averageCostPerKm: 9.3,

    dieselPricePerLitre: 90,

    monthlyTyresSpares: 2450,
    monthlyRepairs: 1750,
    monthlyBhatta: 6900,

    sparesDays: [25],
    repairDays: [9, 19],
  },

  {
    vehicleId: "VEH-005",

    totalDistanceKm: 4800,
    averageCostPerKm: 13,

    dieselPricePerLitre: 90,

    monthlyTyresSpares: 5100,
    monthlyRepairs: 2790,
    monthlyBhatta: 8100,

    sparesDays: [6, 20],
    repairDays: [13, 24],
  },
];

// ============================================================
// Deterministic Data Distribution
// ============================================================

function distributeTotal(
  total: number,
  weights: number[]
): number[] {
  const weightSum = weights.reduce(
    (sum, weight) => sum + weight,
    0
  );

  if (weightSum <= 0) {
    throw new Error("Invalid distribution weights.");
  }

  const rawValues = weights.map(
    (weight) => (total * weight) / weightSum
  );

  const values = rawValues.map(Math.floor);

  let remaining =
    total -
    values.reduce((sum, value) => sum + value, 0);

  const remainders = rawValues
    .map((value, index) => ({
      index,
      remainder: value - Math.floor(value),
    }))
    .sort((a, b) => b.remainder - a.remainder);

  for (const item of remainders) {
    if (remaining <= 0) {
      break;
    }

    values[item.index] += 1;
    remaining -= 1;
  }

  return values;
}

// ============================================================
// Daily Distance Distribution
// ============================================================

function createDailyDistances(
  totalDistanceKm: number,
  vehicleIndex: number
): number[] {
  const weights = Array.from(
    { length: DEMO_CONFIG.HISTORY_DAYS },
    (_, index) => {
      const variation =
        ((index * 17 + vehicleIndex * 13) % 31) - 15;

      const weeklyVariation =
        index % 7 === 6 ? 0.82 : 1;

      return (100 + variation) * weeklyVariation;
    }
  );

  return distributeTotal(totalDistanceKm, weights);
}

// ============================================================
// Diesel Spend Distribution
// ============================================================

function createDailyDieselSpend(
  config: VehicleHistoryConfig,
  dailyDistances: number[],
  vehicleIndex: number
): Money[] {
  const monthlyDieselSpend = toPaise(
    config.totalDistanceKm *
      config.averageCostPerKm
  );

  const weights = dailyDistances.map(
    (distance, index) => {
      const normalVariation =
        1 +
        (((index * 7 + vehicleIndex * 11) % 13) - 6) /
          100;

      if (config.vehicleId === "VEH-003") {
        let driftMultiplier = 1;

        if (index < 7) {
          driftMultiplier = 0.82;
        } else if (index < 14) {
          driftMultiplier = 0.94;
        } else if (index < 21) {
          driftMultiplier = 1.08;
        } else {
          driftMultiplier = 1.18;
        }

        return (
          distance *
          normalVariation *
          driftMultiplier
        );
      }

      return distance * normalVariation;
    }
  );

  return distributeTotal(
    monthlyDieselSpend,
    weights
  );
}

// ============================================================
// Driver Bhatta Distribution
// ============================================================

function createDailyBhatta(
  monthlyBhatta: number,
  vehicleIndex: number
): Money[] {
  const weights = Array.from(
    { length: DEMO_CONFIG.HISTORY_DAYS },
    (_, index) => {
      return (
        100 +
        ((index * 11 + vehicleIndex * 17) % 31) -
        15
      );
    }
  );

  return distributeTotal(
    monthlyBhatta,
    weights
  ).map(toPaise);
}

// ============================================================
// Irregular Repair & Spare Expenses
// ============================================================

function createIrregularExpenses(
  totalRupees: number,
  expenseDays: number[]
): Money[] {
  const values: Money[] = Array.from(
    { length: DEMO_CONFIG.HISTORY_DAYS },
    () => 0
  );

  if (expenseDays.length === 0) {
    return values;
  }

  const weights = expenseDays.map(
    (_, index) => (index % 2 === 0 ? 55 : 45)
  );

  const distributed = distributeTotal(
    totalRupees,
    weights
  );

  expenseDays.forEach((day, index) => {
    values[day - 1] = toPaise(
      distributed[index]
    );
  });

  return values;
}

// ============================================================
// Fleet History Result
// ============================================================

export interface SeedFleetHistory {
  trips: TripRecord[];
  fleetHistory: FleetHistoryRecord[];
}

// ============================================================
// Generate 30-Day Trip & Expense History
// ============================================================

export function createSeedHistory(
  drivers: Driver[],
  vehicles: Vehicle[],
  reference: ISODateTime = nowISO()
): SeedFleetHistory {
  const trips: TripRecord[] = [];

  const fleetHistory: FleetHistoryRecord[] = [];

  VEHICLE_HISTORY_CONFIGS.forEach(
    (config, vehicleIndex) => {
      const vehicle = vehicles.find(
        (item) => item.id === config.vehicleId
      );

      const driver = drivers.find(
        (item) =>
          item.vehicleId === config.vehicleId
      );

      if (!vehicle || !driver) {
        throw new Error(
          `Missing driver or vehicle for ${config.vehicleId}`
        );
      }

      const distances = createDailyDistances(
        config.totalDistanceKm,
        vehicleIndex
      );

      const dieselExpenses = createDailyDieselSpend(
        config,
        distances,
        vehicleIndex
      );

      const bhattaExpenses = createDailyBhatta(
        config.monthlyBhatta,
        vehicleIndex
      );

      const sparesExpenses = createIrregularExpenses(
        config.monthlyTyresSpares,
        config.sparesDays
      );

      const repairExpenses = createIrregularExpenses(
        config.monthlyRepairs,
        config.repairDays
      );

      let runningOdometer =
        vehicle.currentOdometerKm -
        config.totalDistanceKm;

      for (
        let index = 0;
        index < DEMO_CONFIG.HISTORY_DAYS;
        index++
      ) {
        const daysAgo =
          DEMO_CONFIG.HISTORY_DAYS - index;

        const date = getISTDate(
          addDays(reference, -daysAgo)
        );

        const dayNumber = String(
          index + 1
        ).padStart(2, "0");

        const distanceKm = distances[index];

        const dieselSpend =
          dieselExpenses[index];

        const tyresSparesSpend =
          sparesExpenses[index];

        const repairSpend =
          repairExpenses[index];

        const bhattaSpend =
          bhattaExpenses[index];

        const openingOdometerKm =
          runningOdometer;

        const closingOdometerKm =
          openingOdometerKm + distanceKm;

        runningOdometer = closingOdometerKm;

        const fuelLitres = Number(
          (
            dieselSpend /
            toPaise(config.dieselPricePerLitre)
          ).toFixed(2)
        );

        const totalSpend = sumMoney([
          dieselSpend,
          tyresSparesSpend,
          repairSpend,
          bhattaSpend,
        ]);

        trips.push({
          id: `TRIP-${vehicle.id}-${dayNumber}`,

          driverId: driver.id,
          vehicleId: vehicle.id,

          date,
          route: vehicle.route,

          distanceKm,
          dieselSpend,
          fuelLitres,

          openingOdometerKm,
          closingOdometerKm,

          linkedTransactionIds: [],

          source: "SEEDED",
        });

        fleetHistory.push({
          id: `HIST-${vehicle.id}-${dayNumber}`,

          date,

          driverId: driver.id,
          vehicleId: vehicle.id,

          dieselSpend,
          tyresSparesSpend,
          repairSpend,
          bhattaSpend,

          totalSpend,

          includedTransactionIds: [],
        });
      }

      if (
        runningOdometer !==
        vehicle.currentOdometerKm
      ) {
        throw new Error(
          `Odometer mismatch for ${vehicle.vehicleNumber}`
        );
      }
    }
  );

  return {
    trips,
    fleetHistory,
  };
}

// ============================================================
// Historical Fleet Totals
// ============================================================

export function calculateHistoricalFleetTotals(
  history: FleetHistoryRecord[]
) {
  return {
    dieselSpend: sumMoney(
      history.map((item) => item.dieselSpend)
    ),

    tyresSparesSpend: sumMoney(
      history.map((item) => item.tyresSparesSpend)
    ),

    repairSpend: sumMoney(
      history.map((item) => item.repairSpend)
    ),

    bhattaSpend: sumMoney(
      history.map((item) => item.bhattaSpend)
    ),

    totalSpend: sumMoney(
      history.map((item) => item.totalSpend)
    ),
  };
}