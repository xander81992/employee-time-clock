export type PunchAction = "IN" | "OUT";

export type Employee = {
  id: string;
  name: string;
  employeeNumber: string;
  active: boolean;
  activeShiftId: string | null;
  activeSince: string | null;
};

export type Shift = {
  id: string;
  employeeId: string;
  employeeName: string;
  employeeNumber: string;
  stationId: string;
  status: "OPEN" | "CLOSED";
  dateKey: string;
  timeIn: string;
  timeOut: string | null;
  totalMinutes: number;
};
