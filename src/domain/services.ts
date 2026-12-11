import type { RoleKey } from "./permissions";

// The three services of the company (see the org chart): montage builds new
// elevators, maintenance looks after them every month, repair fixes them.
export const SERVICES = ["montage", "maintenance", "repair"] as const;
export type Service = (typeof SERVICES)[number];

// A montage project chief leads either the electrical or the mechanical side.
export const SPECIALTIES = ["electrical", "mechanical"] as const;
export type Specialty = (typeof SPECIALTIES)[number];

// The service each chief role heads.
export const CHIEF_SERVICE: Partial<Record<RoleKey, Service>> = {
  project_chief: "montage",
  maintenance_chief: "maintenance",
  repair_chief: "repair",
};

// People with these roles work inside one service; the account forms ask for it.
export const SERVICE_ROLES: RoleKey[] = ["project_chief", "maintenance_chief", "repair_chief", "technician"];

export const isService = (value: unknown): value is Service => SERVICES.includes(value as Service);
export const isSpecialty = (value: unknown): value is Specialty => SPECIALTIES.includes(value as Specialty);

export type ServicePlacement = { service: Service | null; specialty: Specialty | null };

// Works out the service and specialty an account keeps, given its roles and
// what was asked. A chief role decides the service: it is filled in when
// missing, and a different service is refused. A person heads one service at
// most, and only a montage person has a specialty. Returns an error message
// (English, as the other account rules) or the placement to store.
export function placeInService(
  roles: RoleKey[],
  asked: { service?: Service | null; specialty?: Specialty | null },
): { error: string } | ServicePlacement {
  const headed = [...new Set(roles.map((role) => CHIEF_SERVICE[role]).filter((s): s is Service => Boolean(s)))];
  if (headed.length > 1) return { error: "A person heads one service only: keep a single chief role." };
  const chiefOf = headed[0];
  if (asked.service && chiefOf && asked.service !== chiefOf) {
    return { error: "The service must be the one this chief role heads." };
  }
  const service = asked.service ?? chiefOf ?? null;
  const specialty = service === "montage" ? (asked.specialty ?? null) : null;
  if (asked.specialty && service !== "montage") return { error: "Only a montage person has a speciality." };
  return { service, specialty };
}
