"use client";

import * as React from "react";
import { Label } from "@/components/ui/label";
import { Select } from "@/components/ui/select";
import {
  formatRegion,
  getDistrictsForState,
  INDIAN_STATES,
  parseRegion,
} from "@/lib/india-locations";

/**
 * Cascading Indian State/UT and District selector returning a combined
 * "<District>, <State>" region value compatible with Touchline models.
 */
export function RegionSelector({
  idPrefix,
  value,
  onChange,
  stateLabel = "State / UT",
  districtLabel = "District",
}: {
  idPrefix: string;
  value: string;
  onChange: (nextRegion: string) => void;
  stateLabel?: string;
  districtLabel?: string;
}) {
  const { state, district } = React.useMemo(() => parseRegion(value), [value]);
  const districts = React.useMemo(() => getDistrictsForState(state), [state]);

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-state`}>{stateLabel}</Label>
        <Select
          id={`${idPrefix}-state`}
          value={state}
          onChange={(e) => {
            const nextState = e.target.value;
            const nextDistricts = getDistrictsForState(nextState);
            const firstDistrict = nextDistricts[0] ?? "";
            onChange(firstDistrict ? formatRegion(firstDistrict, nextState) : nextState);
          }}
        >
          {INDIAN_STATES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </Select>
      </div>

      <div className="space-y-1.5">
        <Label htmlFor={`${idPrefix}-district`}>{districtLabel}</Label>
        <Select
          id={`${idPrefix}-district`}
          value={district}
          onChange={(e) => onChange(formatRegion(e.target.value, state))}
        >
          {districts.map((dist) => (
            <option key={dist} value={dist}>
              {dist}
            </option>
          ))}
        </Select>
      </div>
    </div>
  );
}

/**
 * Cascading State / UT + District filter dropdowns for GET search forms (/trials, /players/search).
 */
export function RegionFilterSelects({
  idPrefix,
  initialState = "",
  initialDistrict = "",
}: {
  idPrefix: string;
  initialState?: string;
  initialDistrict?: string;
}) {
  const [selectedState, setSelectedState] = React.useState(initialState);
  const [selectedDistrict, setSelectedDistrict] = React.useState(initialDistrict);

  React.useEffect(() => {
    setSelectedState(initialState);
    setSelectedDistrict(initialDistrict);
  }, [initialState, initialDistrict]);

  const districts = React.useMemo(
    () => (selectedState ? getDistrictsForState(selectedState) : []),
    [selectedState]
  );

  return (
    <>
      <div>
        <label htmlFor={`${idPrefix}-state`} className="mb-1 block text-xs font-semibold text-pitch-900">
          State / UT
        </label>
        <select
          id={`${idPrefix}-state`}
          name="state"
          value={selectedState}
          onChange={(e) => {
            setSelectedState(e.target.value);
            setSelectedDistrict("");
          }}
          className="h-9 w-full rounded-md border border-input bg-white px-2.5 text-sm"
        >
          <option value="">All States</option>
          {INDIAN_STATES.map((st) => (
            <option key={st} value={st}>
              {st}
            </option>
          ))}
        </select>
      </div>

      <div>
        <label htmlFor={`${idPrefix}-district`} className="mb-1 block text-xs font-semibold text-pitch-900">
          District
        </label>
        <select
          id={`${idPrefix}-district`}
          name="district"
          value={selectedDistrict}
          disabled={!selectedState}
          onChange={(e) => setSelectedDistrict(e.target.value)}
          className="h-9 w-full rounded-md border border-input bg-white px-2.5 text-sm disabled:cursor-not-allowed disabled:opacity-60"
        >
          <option value="">{selectedState ? "All Districts" : "Select State First"}</option>
          {districts.map((dist) => (
            <option key={dist} value={dist}>
              {dist}
            </option>
          ))}
        </select>
      </div>
    </>
  );
}
