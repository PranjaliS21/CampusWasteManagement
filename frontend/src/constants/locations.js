// Centralized campus location list — single source of truth for the frontend.
// Backend mirror: backend/services/locations.py. Keep both in sync.
export const CAMPUS_LOCATIONS = [
  "Admin Block",
  "ECE Block",
  "Mech Block",
  "Niramaya Block",
  "MBA Block",
  "Central Library Block",
  "Canteen Block",
  "Girls Hostel",
  "Boys Hostel",
  "Other",
];

export const CUSTOM_LOCATION = "Other";

// Table/analytics display label for a complaint with a custom location or manual address
export const locationDisplay = (complaint) => {
  if (!complaint) return "";
  if (complaint.location_display) return complaint.location_display;
  if (complaint.is_manual_address && complaint.address_building) {
    const parts = [complaint.address_building];
    if (complaint.address_floor) parts.push(`Floor: ${complaint.address_floor}`);
    if (complaint.address_room) parts.push(`Room: ${complaint.address_room}`);
    let addr = parts.join(', ');
    if (complaint.address_landmark) addr += ` (Near ${complaint.address_landmark})`;
    return `Manual Address — ${addr}`;
  }
  if (complaint.location === CUSTOM_LOCATION && complaint.custom_location) {
    return `Other — ${complaint.custom_location}`;
  }
  return complaint.location;
};

// Location filter options: All + the canonical list
export const LOCATION_FILTER_OPTIONS = ["All Locations", ...CAMPUS_LOCATIONS];

// Sort options for the complaints page
export const LOCATION_SORT_OPTIONS = [
  { value: "location_asc", label: "Location: A–Z" },
  { value: "location_desc", label: "Location: Z–A" },
  { value: "reported_at_desc", label: "Newest First" },
  { value: "reported_at_asc", label: "Oldest First" },
  { value: "priority_desc", label: "Highest Priority First" },
  { value: "priority_asc", label: "Lowest Priority First" },
];
