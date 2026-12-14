/**
 * The 16 administration heads and the extra fields each one asks for on the request form.
 * Names / active state live in the database (Settings → Categories); this file defines
 * the dynamic form fields per category slug.
 */

export type FieldType = "text" | "textarea" | "number" | "date" | "datetime" | "select" | "vehicle" | "vendor" | "user";

export interface DynField {
  key: string;
  label: string;
  type: FieldType;
  required?: boolean;
  options?: string[];
  placeholder?: string;
  /** visible to processors only (filled during processing) */
  processing?: boolean;
}

export interface CategoryDef {
  code: string;
  slug: string;
  name: string;
  icon: string;
  description: string;
  tracksInventory?: boolean;
  fields: DynField[];
  /** module page that holds dedicated records for this head */
  module?: { href: string; label: string };
}

export const CATEGORY_DEFS: CategoryDef[] = [
  {
    code: "01",
    slug: "transport",
    name: "Transport Management",
    icon: "Car",
    description: "Vehicle requests, trips and transportation",
    module: { href: "/transport", label: "Vehicles & trips" },
    fields: [
      { key: "purpose", label: "Travel purpose", type: "text", required: true },
      { key: "destination", label: "Destination", type: "text", required: true },
      { key: "travelDateTime", label: "Travel date & time", type: "datetime", required: true },
      { key: "returnDateTime", label: "Return date & time", type: "datetime" },
      { key: "passengers", label: "Number of passengers", type: "number", required: true },
      { key: "vehicleId", label: "Allocated vehicle", type: "vehicle", processing: true },
      { key: "driver", label: "Driver", type: "text", processing: true },
      { key: "tripStatus", label: "Trip status", type: "select", options: ["Scheduled", "On Trip", "Returned", "Cancelled"], processing: true },
    ],
  },
  {
    code: "02",
    slug: "fuel",
    name: "Fuel Management",
    icon: "Fuel",
    description: "Vehicle-wise fuel purchase and consumption",
    module: { href: "/transport?tab=fuel", label: "Fuel records" },
    fields: [
      { key: "vehicleId", label: "Vehicle", type: "vehicle", required: true },
      { key: "fuelType", label: "Fuel type", type: "select", options: ["Octane", "Petrol", "Diesel", "CNG", "LPG"], required: true },
      { key: "litres", label: "Quantity (litres)", type: "number", required: true },
    ],
  },
  {
    code: "03",
    slug: "office-supplies",
    name: "Office Supplies",
    icon: "Package",
    description: "Office supply requests, purchase and distribution",
    tracksInventory: true,
    module: { href: "/inventory?category=office-supplies", label: "Supply stock" },
    fields: [{ key: "itemName", label: "Item name", type: "text", required: true }],
  },
  {
    code: "04",
    slug: "stationery",
    name: "Stationery Management",
    icon: "PenLine",
    description: "Stationery requests, stock and distribution",
    tracksInventory: true,
    module: { href: "/inventory?category=stationery", label: "Stationery stock" },
    fields: [{ key: "itemName", label: "Item name", type: "text", required: true }],
  },
  {
    code: "05",
    slug: "printing",
    name: "Printing & Photocopy",
    icon: "Printer",
    description: "Department-wise printing and photocopy",
    fields: [
      { key: "pages", label: "Number of pages", type: "number", required: true },
      { key: "copies", label: "Copies", type: "number" },
      { key: "colorMode", label: "Colour", type: "select", options: ["Black & White", "Color"], required: true },
      { key: "paperSize", label: "Paper size", type: "select", options: ["A4", "Letter", "Legal", "A3"] },
      { key: "purpose", label: "Printing purpose", type: "text", required: true },
    ],
  },
  {
    code: "06",
    slug: "utilities",
    name: "Utilities Management",
    icon: "Lightbulb",
    description: "Electricity, gas, water, internet and other bills",
    module: { href: "/expenses?tab=utilities", label: "Utility bills" },
    fields: [
      { key: "utilityType", label: "Utility", type: "select", options: ["Electricity", "Gas", "Water", "Internet", "Telephone", "Other"], required: true },
      { key: "accountNo", label: "Account / meter no.", type: "text" },
      { key: "billMonth", label: "Bill month", type: "text", placeholder: "e.g. Nov 2026" },
      { key: "dueDate", label: "Due date", type: "date" },
    ],
  },
  {
    code: "07",
    slug: "cleaning",
    name: "Cleaning Materials",
    icon: "SprayCan",
    description: "Cleaning material requests and distribution",
    tracksInventory: true,
    module: { href: "/inventory?category=cleaning", label: "Cleaning stock" },
    fields: [{ key: "itemName", label: "Item name", type: "text", required: true }],
  },
  {
    code: "08",
    slug: "guest-house",
    name: "Guest House Management",
    icon: "House",
    description: "Guest house booking requests",
    fields: [
      { key: "guestName", label: "Guest name", type: "text", required: true },
      { key: "checkIn", label: "Check-in date", type: "date", required: true },
      { key: "checkOut", label: "Check-out date", type: "date", required: true },
      { key: "guests", label: "Number of guests", type: "number", required: true },
      { key: "purpose", label: "Booking purpose", type: "text" },
      { key: "bookingStatus", label: "Booking status", type: "select", options: ["Pending", "Confirmed", "Checked In", "Checked Out", "Cancelled"], processing: true },
    ],
  },
  {
    code: "09",
    slug: "air-ticket",
    name: "Air Ticket Management",
    icon: "Plane",
    description: "Flight booking requests and tickets",
    fields: [
      { key: "passengerName", label: "Passenger name", type: "text", required: true },
      { key: "from", label: "From", type: "text", required: true },
      { key: "to", label: "Destination", type: "text", required: true },
      { key: "departureDate", label: "Departure date", type: "date", required: true },
      { key: "returnDate", label: "Return date", type: "date" },
      { key: "travelClass", label: "Class", type: "select", options: ["Economy", "Premium Economy", "Business"] },
      { key: "airline", label: "Airline", type: "text", processing: true },
      { key: "pnr", label: "Booking confirmation / PNR", type: "text", processing: true },
    ],
  },
  {
    code: "10",
    slug: "courier",
    name: "Courier Management",
    icon: "Mail",
    description: "Courier dispatch and delivery tracking",
    fields: [
      { key: "sender", label: "Sender", type: "text", required: true },
      { key: "receiver", label: "Receiver", type: "text", required: true },
      { key: "receiverPhone", label: "Receiver phone", type: "text" },
      { key: "address", label: "Delivery address", type: "textarea", required: true },
      { key: "courierCompany", label: "Courier company", type: "select", options: ["Sundarban", "SA Paribahan", "Pathao", "RedX", "Steadfast", "DHL", "FedEx", "Other"], processing: true },
      { key: "trackingNo", label: "Tracking number", type: "text", processing: true },
      { key: "dispatchDate", label: "Dispatch date", type: "date", processing: true },
      { key: "deliveryStatus", label: "Delivery status", type: "select", options: ["Pending", "Dispatched", "In Transit", "Delivered", "Returned"], processing: true },
    ],
  },
  {
    code: "11",
    slug: "maintenance",
    name: "Maintenance Management",
    icon: "Wrench",
    description: "Office repair and maintenance work",
    fields: [
      { key: "maintenanceCategory", label: "Maintenance category", type: "select", options: ["Electrical", "Plumbing", "AC / Cooling", "Furniture", "IT / Network", "Civil / Painting", "Other"], required: true },
      { key: "location", label: "Location", type: "text", required: true },
      { key: "technician", label: "Assigned technician", type: "text", processing: true },
    ],
  },
  {
    code: "12",
    slug: "petty-cash",
    name: "Petty Cash Management",
    icon: "Wallet",
    description: "Petty cash requests and ledger",
    module: { href: "/expenses?tab=petty-cash", label: "Petty cash ledger" },
    fields: [{ key: "expenseDate", label: "Expense date", type: "date" }],
  },
  {
    code: "13",
    slug: "events",
    name: "Events / Entertainment",
    icon: "PartyPopper",
    description: "Event and entertainment requests",
    fields: [
      { key: "eventName", label: "Event name", type: "text", required: true },
      { key: "eventDate", label: "Event date", type: "date", required: true },
      { key: "venue", label: "Venue", type: "text" },
      { key: "attendees", label: "Expected attendees", type: "number" },
      { key: "eventStatus", label: "Event status", type: "select", options: ["Planning", "Confirmed", "Done", "Cancelled"], processing: true },
    ],
  },
  {
    code: "14",
    slug: "sim-mobile",
    name: "SIM / Mobile Management",
    icon: "Smartphone",
    description: "SIM allocation and mobile bills",
    module: { href: "/expenses?tab=sim", label: "SIM register" },
    fields: [
      { key: "employeeName", label: "Employee name", type: "text", required: true },
      { key: "requestType", label: "Request type", type: "select", options: ["New SIM", "Replacement", "Limit increase", "Bill payment", "Return SIM"], required: true },
      { key: "operator", label: "Preferred operator", type: "select", options: ["Grameenphone", "Robi", "Banglalink", "Teletalk", "Airtel"] },
      { key: "mobileNumber", label: "Mobile number", type: "text", processing: true },
    ],
  },
  {
    code: "15",
    slug: "vehicle-maintenance",
    name: "Vehicle Maintenance",
    icon: "CarFront",
    description: "Vehicle servicing, repair and spare parts",
    module: { href: "/transport?tab=maintenance", label: "Maintenance history" },
    fields: [
      { key: "vehicleId", label: "Vehicle", type: "vehicle", required: true },
      { key: "serviceType", label: "Work type", type: "select", options: ["Servicing", "Repair", "Spare parts", "Inspection"], required: true },
      { key: "serviceProvider", label: "Service provider", type: "text", processing: true },
    ],
  },
  {
    code: "16",
    slug: "vendor",
    name: "Vendor Management",
    icon: "Handshake",
    description: "Vendor enlistment and vendor-related requests",
    module: { href: "/vendors", label: "Vendor list" },
    fields: [
      { key: "vendorName", label: "Proposed vendor name", type: "text", required: true },
      { key: "serviceCategory", label: "Service category", type: "text" },
      { key: "contact", label: "Contact details", type: "text" },
    ],
  },
];

export const CATEGORY_BY_SLUG = Object.fromEntries(CATEGORY_DEFS.map((c) => [c.slug, c]));

export function categoryFields(slug: string): DynField[] {
  return CATEGORY_BY_SLUG[slug]?.fields ?? [];
}
