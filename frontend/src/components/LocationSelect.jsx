import React, { useMemo, useState } from 'react';
import { MapPin, ChevronDown, Search } from 'lucide-react';
import { CAMPUS_LOCATIONS, CUSTOM_LOCATION } from '../constants/locations';

/**
 * Reusable searchable campus location dropdown.
 *
 * value: current standard location ('' allowed)
 * onLocationChange(value): standard location changed
 * customValue / onCustomChange: free-text shown when 'Other' is selected
 * searchable: enable the built-in search input (default true)
 */
export const LocationSelect = ({
  id = 'location-select',
  value = '',
  onLocationChange,
  customValue = '',
  onCustomChange,
  searchable = true,
  placeholder = 'Select campus location',
  required = false,
  customPlaceholder = 'e.g. Sports Ground, Gate No. 2',
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');

  const filtered = useMemo(() => {
    if (!query.trim()) return CAMPUS_LOCATIONS;
    return CAMPUS_LOCATIONS.filter((loc) => loc.toLowerCase().includes(query.trim().toLowerCase()));
  }, [query]);

  const pick = (loc) => {
    onLocationChange(loc);
    if (loc !== CUSTOM_LOCATION) onCustomChange?.('');
    setOpen(false);
    setQuery('');
  };

  const showCustom = value === CUSTOM_LOCATION;

  return (
    <div className="location-select-wrap">
      <div className={`location-select ${open ? 'open' : ''}`}>
        <button
          type="button"
          className="location-select-btn"
          onClick={() => setOpen((v) => !v)}
          aria-haspopup="listbox"
          aria-expanded={open}
        >
          <MapPin size={14} />
          <span className={value ? '' : 'placeholder-text'}>{value || placeholder}</span>
          <ChevronDown size={14} className="chev" />
        </button>

        {open && (
          <div className="location-select-menu" role="listbox">
            {searchable && (
              <div className="location-search">
                <Search size={13} />
                <input
                  autoFocus
                  type="text"
                  placeholder="Search locations..."
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
              </div>
            )}
            <ul>
              {filtered.map((loc) => (
                <li key={loc}>
                  <button
                    type="button"
                    className={loc === value ? 'selected' : ''}
                    onClick={() => pick(loc)}
                  >
                    {loc}
                  </button>
                </li>
              ))}
              {!filtered.length && <li className="no-results">No matching locations</li>}
            </ul>
          </div>
        )}
      </div>
      {required && !value && <span className="req"> *</span>}

      {showCustom && (
        <div className="form-group location-custom-field">
          <label htmlFor={`${id}-custom`}>Specify Location <span className="req">*</span></label>
          <input
            id={`${id}-custom`}
            type="text"
            required
            maxLength={200}
            placeholder={customPlaceholder}
            value={customValue}
            onChange={(e) => onCustomChange?.(e.target.value)}
          />
          <small className="field-hint">
            Describe the exact spot — stored separately from the standard location list.
          </small>
        </div>
      )}
    </div>
  );
};

export default LocationSelect;
