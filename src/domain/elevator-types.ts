// The kinds of elevator installed in Tunisia. The installation work depends on
// the kind (machine room or not, hydraulic power unit, pit and headroom), so
// a project records it for each elevator. The database accepts only these
// keys (check constraint "elevators_type_known"); labels are in the
// dictionaries under "elevType.<key>".
export const ELEVATOR_TYPES = [
  "traction_mr", // electric traction, with a machine room
  "traction_mrl", // electric traction, machine-room-less (gearless in the shaft)
  "hydraulic", // hydraulic (oléodynamique), power unit beside the shaft
  "goods", // goods lift (monte-charge)
  "bed", // bed or hospital lift (monte-malade)
  "dumbwaiter", // dumbwaiter (monte-plats)
  "panoramic", // panoramic (glass car)
  "home", // home lift (villa, private house)
  "platform", // platform lift for reduced mobility (PMR)
  "car", // car lift (monte-voiture)
  "escalator", // escalator
  "moving_walk", // moving walkway
  "other",
] as const;
export type ElevatorType = (typeof ELEVATOR_TYPES)[number];

export const isElevatorType = (value: string): value is ElevatorType => (ELEVATOR_TYPES as readonly string[]).includes(value);
