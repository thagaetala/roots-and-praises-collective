import { useState } from "react";
import { CalendarIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { decadeOf, fullMonthNames, type DateChoice, type DateDraft } from "@/lib/heritage-data";

const fieldClass =
  "h-12 w-full rounded-xl border border-input bg-background px-3 text-base text-foreground outline-none transition focus-visible:ring-2 focus-visible:ring-ring";

/** A few large options shown side by side, one of which is always chosen. */
export function ChoiceCards<Value extends string>({
  name,
  options,
  value,
  onChange,
  className,
}: {
  name: string;
  options: { value: Value; label: string }[];
  value: Value;
  onChange: (value: Value) => void;
  className: string;
}) {
  return (
    <div className={`grid gap-2 ${className}`}>
      {options.map((option) => (
        <label
          key={option.value}
          className="flex min-h-12 min-w-0 cursor-pointer items-center gap-2.5 rounded-xl border border-input bg-background px-3 py-2 text-sm leading-5 transition has-checked:border-primary has-checked:bg-secondary has-checked:font-medium has-focus-visible:ring-2 has-focus-visible:ring-ring"
        >
          <input
            type="radio"
            name={name}
            value={option.value}
            checked={value === option.value}
            onChange={() => onChange(option.value)}
            className="size-4 shrink-0 accent-primary outline-none"
          />
          {option.label}
        </label>
      ))}
    </div>
  );
}

const choices: { value: DateChoice; label: string }[] = [
  { value: "exact", label: "Exact date" },
  { value: "year", label: "Year or approximate year (Circa)" },
  { value: "decade", label: "Around a decade (e.g. 1940s)" },
  { value: "unknown", label: "Not sure" },
];

const OLDEST_DECADE = 1700;
const currentDecade = Math.floor(new Date().getFullYear() / 10) * 10;
const decades = Array.from(
  { length: (currentDecade - OLDEST_DECADE) / 10 + 1 },
  (_, index) => currentDecade - index * 10,
);

/** Asks first how well a date is known, then only for the parts the family can answer. */
export function ApproximateDatePicker({
  id,
  label,
  value,
  onChange,
}: {
  id: string;
  label: string;
  value: DateDraft;
  onChange: (value: DateDraft) => void;
}) {
  const [calendarOpen, setCalendarOpen] = useState(false);
  const change = (part: Partial<DateDraft>) => onChange({ ...value, ...part });
  const chosenDecade = decadeOf(value.year);
  const yearField = (
    <div className="space-y-1.5">
      <Label htmlFor={`${id}-year`}>Year</Label>
      <Input
        id={`${id}-year`}
        inputMode="numeric"
        autoComplete="off"
        maxLength={4}
        placeholder="1942"
        value={value.year}
        onChange={(event) => change({ year: event.target.value.trim() })}
        className={fieldClass}
      />
    </div>
  );
  return (
    <fieldset className="min-w-0 space-y-3">
      <legend className="mb-2 text-sm font-medium leading-none">{label}</legend>
      <ChoiceCards
        name={`${id}-choice`}
        className="grid-cols-2"
        options={choices}
        value={value.choice}
        // A decade's first year was never given as a year, so it does not carry over.
        onChange={(choice) =>
          change({ choice, ...(value.choice === "decade" ? { year: "" } : {}) })
        }
      />
      {value.choice === "exact" && (
        <>
          <div className="grid grid-cols-[minmax(0,0.7fr)_minmax(0,1.3fr)_minmax(0,0.9fr)] gap-2">
            <div className="space-y-1.5">
              <Label htmlFor={`${id}-day`}>Day</Label>
              <Input
                id={`${id}-day`}
                inputMode="numeric"
                autoComplete="off"
                maxLength={2}
                placeholder="19"
                value={value.day}
                onChange={(event) => change({ day: event.target.value.trim() })}
                className={fieldClass}
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor={`${id}-month`}>Month</Label>
              <select
                id={`${id}-month`}
                value={value.month}
                onChange={(event) => change({ month: event.target.value })}
                className={fieldClass}
              >
                <option value="">Choose</option>
                {fullMonthNames.map((month, index) => (
                  <option key={month} value={index + 1}>
                    {month}
                  </option>
                ))}
              </select>
            </div>
            {yearField}
          </div>
          <Popover open={calendarOpen} onOpenChange={setCalendarOpen}>
            <PopoverTrigger asChild>
              <Button type="button" variant="outline" className="h-11 rounded-xl">
                <CalendarIcon className="size-4" /> Choose on a calendar
              </Button>
            </PopoverTrigger>
            <PopoverContent className="w-auto p-0" align="start">
              <Calendar
                mode="single"
                captionLayout="dropdown"
                defaultMonth={
                  /^[1-9]\d{3}$/.test(value.year)
                    ? new Date(Number(value.year), Number(value.month || 1) - 1, 1)
                    : new Date()
                }
                startMonth={new Date(1700, 0)}
                endMonth={new Date(2100, 11)}
                selected={
                  value.day && value.month && value.year
                    ? new Date(Number(value.year), Number(value.month) - 1, Number(value.day))
                    : undefined
                }
                onSelect={(date) => {
                  if (!date) return;
                  change({
                    year: String(date.getFullYear()),
                    month: String(date.getMonth() + 1),
                    day: String(date.getDate()),
                  });
                  setCalendarOpen(false);
                }}
                autoFocus
                className="pointer-events-auto p-3"
              />
            </PopoverContent>
          </Popover>
          <p className="text-xs leading-5 text-muted-foreground">
            Leave the day empty if you only know the month and year.
          </p>
        </>
      )}
      {value.choice === "year" && (
        <div className="grid grid-cols-[minmax(0,0.8fr)_minmax(0,1.2fr)] items-end gap-3">
          {yearField}
          <label className="flex min-h-12 cursor-pointer items-center gap-2.5 text-sm leading-5">
            <input
              type="checkbox"
              checked={value.about}
              onChange={(event) => change({ about: event.target.checked })}
              className="size-5 shrink-0 accent-primary"
            />
            Around this year, not certain
          </label>
        </div>
      )}
      {value.choice === "decade" && (
        <div className="space-y-1.5">
          <Label htmlFor={`${id}-decade`}>Decade</Label>
          <select
            id={`${id}-decade`}
            value={chosenDecade ?? ""}
            onChange={(event) => change({ year: event.target.value })}
            className={fieldClass}
          >
            <option value="">Choose a decade</option>
            {[
              ...decades,
              ...(chosenDecade === null || decades.includes(chosenDecade) ? [] : [chosenDecade]),
            ].map((decade) => (
              <option key={decade} value={decade}>
                {decade}s
              </option>
            ))}
          </select>
        </div>
      )}
    </fieldset>
  );
}
