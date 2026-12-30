"""
Centralized campus location registry.

Single source of truth for the ten standard campus locations.
Used by complaint validation, analytics grouping, and the seed script.
The frontend keeps a mirrored list in frontend/src/constants/locations.js.
"""

CAMPUS_LOCATIONS = [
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
]

CUSTOM_LOCATION = "Other"


def is_valid_location(value):
    return value in CAMPUS_LOCATIONS


def location_sort_key(label):
    """Deterministic sort key for display-grouping of location labels."""
    base = label
    for prefix in ("Other — ", "Other - "):
        if label.startswith(prefix):
            base = prefix  # group all custom locations together under "Other"
            break
    try:
        index = CAMPUS_LOCATIONS.index(base)
    except ValueError:
        index = len(CAMPUS_LOCATIONS)
    return (index, label)


def format_manual_address(building, floor=None, room=None, landmark=None, directions=None):
    """Formats manual address components into a clean, human-readable display string."""
    parts = []
    if building and building.strip():
        parts.append(building.strip())
    if floor and floor.strip():
        parts.append(f"Floor: {floor.strip()}")
    if room and room.strip():
        parts.append(f"Room: {room.strip()}")
    main_loc = ", ".join(parts)
    if landmark and landmark.strip():
        main_loc += f" (Near {landmark.strip()})"
    return f"Manual Address — {main_loc}" if main_loc else "Manual Address"


def resolve_canonical_location(building):
    """
    Map an entered building to one of the canonical campus locations if a close match exists,
    otherwise returns CUSTOM_LOCATION ('Other').
    """
    if not building:
        return CUSTOM_LOCATION
    b_clean = building.strip().lower()
    for loc in CAMPUS_LOCATIONS:
        if loc == CUSTOM_LOCATION:
            continue
        if loc.lower() in b_clean or b_clean in loc.lower():
            return loc
    return CUSTOM_LOCATION
