import type { Option } from "./fields";

// The eight statuses of an elevator, in the order of its life, with the words shown for them.
export const ELEVATOR_STATUS_OPTIONS: Option[] = [
  { value: "planned", label: "Planned" },
  { value: "in_procurement", label: "In procurement" },
  { value: "manufacturing", label: "Manufacturing" },
  { value: "ready_for_delivery", label: "Ready for delivery" },
  { value: "installation_in_progress", label: "Installation in progress" },
  { value: "operational", label: "Operational" },
  { value: "under_maintenance", label: "Under maintenance" },
  { value: "out_of_service", label: "Out of service" },
];
