import * as Schema from "effect/Schema";
import * as Str from "effect/String";

export const HueSchema = Schema.Literals([
  "blue",
  "honey",
  "indigo",
  "plum",
  "slate",
  "violet",
]);

export type Hue = typeof HueSchema.Type;

export const NameSchema = Schema.String.pipe(
  Schema.check(Schema.isMinLength(1)),
  Schema.check(Schema.isMaxLength(120))
);

export const NoteSchema = Schema.String.pipe(
  Schema.check(Schema.isMaxLength(5000))
);

export const AmountSchema = Schema.Int.pipe(
  Schema.check(Schema.isGreaterThan(0)),
  Schema.check(Schema.isLessThanOrEqualTo(Number.MAX_SAFE_INTEGER))
);

export const BudgetSchema = Schema.Int.pipe(
  Schema.check(Schema.isGreaterThanOrEqualTo(0)),
  Schema.check(Schema.isLessThanOrEqualTo(Number.MAX_SAFE_INTEGER))
);

export const DateStringSchema = Schema.String.pipe(
  Schema.check(Schema.isPattern(/^\d{4}-\d{2}-\d{2}$/u)),
  Schema.check(
    Schema.makeFilter((input: string) => {
      const [yearText, monthText, dayText] = Str.split(input, "-");
      const year = yearText === undefined ? Number.NaN : Number(yearText);
      const month = monthText === undefined ? Number.NaN : Number(monthText);
      const day = dayText === undefined ? Number.NaN : Number(dayText);

      const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);

      const daysInMonth = [
        31,
        leapYear ? 29 : 28,
        31,
        30,
        31,
        30,
        31,
        31,
        30,
        31,
        30,
        31,
      ];

      const isReal =
        Number.isInteger(year) &&
        Number.isInteger(month) &&
        month >= 1 &&
        month <= 12 &&
        Number.isInteger(day) &&
        day >= 1 &&
        day <= (daysInMonth[month - 1] ?? 0);

      return isReal ? true : "date is not a real calendar date";
    })
  )
);

const dateRangeCheck = Schema.makeFilter(
  (input: { startsOn?: string | null; endsOn?: string | null }) =>
    input.startsOn === undefined ||
    input.startsOn === null ||
    input.endsOn === undefined ||
    input.endsOn === null ||
    input.endsOn >= input.startsOn
      ? true
      : "endsOn must be on or after startsOn"
);

export const ProjectSummarySchema = Schema.Struct({
  can: Schema.Struct({
    archive: Schema.Boolean,
    invite: Schema.Boolean,
    money: Schema.Boolean,
    update: Schema.Boolean,
  }),
  doneTasks: Schema.Int,
  endsOn: Schema.NullOr(DateStringSchema),
  hue: Schema.NullOr(HueSchema),
  id: Schema.String,
  invoicesWaiting: Schema.Int,
  name: NameSchema,
  note: NoteSchema,
  startsOn: Schema.NullOr(DateStringSchema),
  totalTasks: Schema.Int,
});

export type ProjectSummary = typeof ProjectSummarySchema.Type;

export const CreateProjectSchema = Schema.Struct({
  budget: Schema.optionalKey(Schema.NullOr(BudgetSchema)),
  endsOn: Schema.optionalKey(Schema.NullOr(DateStringSchema)),
  hue: Schema.optionalKey(Schema.NullOr(HueSchema)),
  name: NameSchema,
  note: NoteSchema,
  startsOn: Schema.optionalKey(Schema.NullOr(DateStringSchema)),
}).pipe(Schema.check(dateRangeCheck));

export type CreateProject = typeof CreateProjectSchema.Type;

export const UpdateProjectSchema = Schema.Struct({
  budget: Schema.optionalKey(Schema.NullOr(BudgetSchema)),
  endsOn: Schema.optionalKey(Schema.NullOr(DateStringSchema)),
  hue: Schema.optionalKey(Schema.NullOr(HueSchema)),
  id: Schema.String,
  name: Schema.optionalKey(NameSchema),
  note: Schema.optionalKey(NoteSchema),
  startsOn: Schema.optionalKey(Schema.NullOr(DateStringSchema)),
}).pipe(Schema.check(dateRangeCheck));

export type UpdateProject = typeof UpdateProjectSchema.Type;
