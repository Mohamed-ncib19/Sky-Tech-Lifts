// The rules of a maintenance contract, as pure functions: the state it is in
// on a given day, the dates it accepts, and when an inspection can be planned
// under it. A contract names a customer, the elevators it covers and its
// dates. It carries no price: how contracts are priced is an open question
// (docs/ASSUMPTIONS.md Q-04).

import type { Refusal } from "./maintenance-request";

export const CONTRACT_STATES = {
  upcoming: "Not started",
  active: "Active",
  expired: "Expired",
  ended: "Ended early",
} as const;
export type ContractState = keyof typeof CONTRACT_STATES;

// What an inspection planned by the company can be.
export const INSPECTION_CATEGORIES = ["inspection", "preventive_maintenance"] as const;
export type InspectionCategory = (typeof INSPECTION_CATEGORIES)[number];

type ContractDates = { startDate: Date; endDate: Date | null; endedAt: Date | null };

const refuse = (code: string, message: string): Refusal => ({ ok: false, code, message });
const dayNumber = (date: Date) => Math.floor(date.getTime() / 86_400_000);

// The first and the last day are both part of the contract.
export function contractState(contract: ContractDates, today: Date): ContractState {
  if (contract.endedAt) return "ended";
  if (dayNumber(today) < dayNumber(contract.startDate)) return "upcoming";
  if (contract.endDate && dayNumber(today) > dayNumber(contract.endDate)) return "expired";
  return "active";
}

export function checkContractDates(startDate: Date, endDate: Date | null): { ok: true } | Refusal {
  if (endDate && dayNumber(endDate) < dayNumber(startDate)) return refuse("end_before_start", "The last day cannot be before the first day.");
  return { ok: true };
}

// An inspection is planned for a covered elevator, on a day the contract is in force.
export function checkInspection(facts: { contract: ContractDates; covered: boolean; date: Date; today: Date }): { ok: true } | Refusal {
  const { contract, date } = facts;
  if (contract.endedAt) return refuse("contract_ended", "This contract was ended. Nothing more can be planned under it.");
  if (!facts.covered) return refuse("elevator_not_in_contract", "This contract does not cover that elevator.");
  if (dayNumber(date) < dayNumber(facts.today)) return refuse("appointment_past", "Choose today or a later day.");
  const before = dayNumber(date) < dayNumber(contract.startDate);
  const after = contract.endDate !== null && dayNumber(date) > dayNumber(contract.endDate);
  if (before || after) return refuse("outside_contract", "Choose a day between the first and the last day of the contract.");
  return { ok: true };
}

// ── Monthly maintenance ──

// The month a day falls in, as stored on a monthly visit: "2026-12".
export const periodOf = (day: Date) => day.toISOString().slice(0, 7);

// The day of this month's visit: the day of the month the contract started
// on (the 31st becomes the last day of a shorter month), never before today
// nor before the contract's first day. Days are UTC midnights.
export function monthlyVisitDay(startDate: Date, today: Date): Date {
  const year = today.getUTCFullYear();
  const month = today.getUTCMonth();
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const planned = new Date(Date.UTC(year, month, Math.min(startDate.getUTCDate(), lastDay)));
  const earliest = Math.max(today.getTime(), startDate.getTime());
  return planned.getTime() < earliest ? new Date(earliest) : planned;
}
