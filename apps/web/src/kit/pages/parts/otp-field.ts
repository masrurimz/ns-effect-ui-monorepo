import {
  OTPFieldGroup,
  OTPFieldInput,
  OTPFieldRoot,
  OTPFieldSeparator,
} from "@ns-effect-ui/shared/ui/otp-field";
import * as Arr from "effect/Array";
import * as Match from "effect/Match";
import * as Redacted from "effect/Redacted";
import * as Schema from "effect/Schema";
import { UiSchema } from "effect/ui";
import { Html } from "effect/ui/html";
import { OTPField } from "effect/ui/kit";
import { KeyRound } from "lucide";

import type { KitView, PartPage } from "../../kit-page.ts";

const OTPMessage = UiSchema.TaggedEnum({
  Completed: {},
  Rejected: {},
  Updated: { value: Schema.Redacted(Schema.String) },
});

const OTPModel = Schema.Struct({
  done: Schema.Boolean,
  value: Schema.Redacted(Schema.String),
});

const OTPComponent = Html.component({
  message: OTPMessage,
  model: OTPModel,
  name: "OTPFieldSpecimen",
  props: Schema.Struct({}),
}).make({
  init: () => ({ done: false, value: Redacted.make("") }),
  update: {
    Completed: ($) => $.evolve({ done: true }),
    Rejected: ($) => $.evolve({ done: false }),
    Updated: ($, { value }) => $.evolve({ value }),
  },
  view: (h, model) =>
    h.div.class("flex min-w-0 flex-col gap-2").children(
      OTPField(h, {
        key: "otp-specimen",
        onEmit: {
          Completed: () => OTPMessage.Completed(),
          Rejected: () => OTPMessage.Rejected(),
          Updated: ({ value }) => OTPMessage.Updated({ value }),
        },
        props: {
          autoComplete: "one-time-code",
          id: "otp-specimen",
          inputMode: "numeric",
          length: 6,
          name: "code",
          validationType: "numeric",
          value: model.value,
        },
        view: (otpField) =>
          OTPFieldRoot(h, otpField).children(
            OTPFieldGroup(h).children(
              ...Arr.map([0, 1, 2], (index) =>
                OTPFieldInput(h, otpField, {
                  index,
                  length: 6,
                  size: "default",
                })
              )
            ),
            OTPFieldSeparator(h),
            OTPFieldGroup(h).children(
              ...Arr.map([3, 4, 5], (index) =>
                OTPFieldInput(h, otpField, {
                  index,
                  length: 6,
                  size: "default",
                })
              )
            )
          ),
      }),
      h.p.class("m-0 text-sm text-muted-foreground").children(
        Match.value(model.done).pipe(
          Match.when(true, () => "Code complete."),
          Match.orElse(() =>
            Redacted.value(model.value) === ""
              ? "Type the six digits."
              : `Entered ${Redacted.value(model.value).length} of 6.`
          )
        )
      )
    ),
});

const interactive: KitView = (h) =>
  OTPComponent(h, { key: "otp-specimen", props: {} });

const sizes: KitView = (h) =>
  h.div.class("flex min-w-0 flex-col gap-4").children(
    OTPField(h, {
      key: "otp-size-default",
      onEmit: {
        Completed: (): undefined => undefined,
        Rejected: (): undefined => undefined,
        Updated: (): undefined => undefined,
      },
      props: {
        id: "otp-size-default",
        inputMode: "numeric",
        length: 6,
        validationType: "numeric",
        value: Redacted.make("123456"),
      },
      view: (otpField) =>
        OTPFieldRoot(h, otpField).children(
          ...Arr.map([0, 1, 2, 3, 4, 5], (index) =>
            OTPFieldInput(h, otpField, {
              index,
              length: 6,
              size: "default",
            })
          )
        ),
    }),
    OTPField(h, {
      key: "otp-size-lg",
      onEmit: {
        Completed: (): undefined => undefined,
        Rejected: (): undefined => undefined,
        Updated: (): undefined => undefined,
      },
      props: {
        id: "otp-size-lg",
        inputMode: "numeric",
        length: 6,
        validationType: "numeric",
        value: Redacted.make("123456"),
      },
      view: (otpField) =>
        OTPFieldRoot(h, otpField).children(
          ...Arr.map([0, 1, 2, 3, 4, 5], (index) =>
            OTPFieldInput(h, otpField, {
              index,
              length: 6,
              size: "lg",
            })
          )
        ),
    }),
    OTPField(h, {
      key: "otp-size-code",
      onEmit: {
        Completed: (): undefined => undefined,
        Rejected: (): undefined => undefined,
        Updated: (): undefined => undefined,
      },
      props: {
        id: "otp-size-code",
        inputMode: "numeric",
        length: 6,
        validationType: "numeric",
        value: Redacted.make("123456"),
      },
      view: (otpField) =>
        OTPFieldRoot(h, otpField).children(
          ...Arr.map([0, 1, 2, 3, 4, 5], (index) =>
            OTPFieldInput(h, otpField, {
              index,
              length: 6,
              size: "code",
            })
          )
        ),
    })
  );

const states: KitView = (h) =>
  h.div.class("flex min-w-0 flex-col gap-4").children(
    OTPField(h, {
      key: "otp-disabled",
      onEmit: {
        Completed: (): undefined => undefined,
        Rejected: (): undefined => undefined,
        Updated: (): undefined => undefined,
      },
      props: {
        disabled: true,
        id: "otp-disabled",
        inputMode: "numeric",
        length: 6,
        validationType: "numeric",
        value: Redacted.make("123456"),
      },
      view: (otpField) =>
        OTPFieldRoot(h, otpField).children(
          ...Arr.map([0, 1, 2, 3, 4, 5], (index) =>
            OTPFieldInput(h, otpField, {
              index,
              length: 6,
              size: "default",
            })
          )
        ),
    }),
    OTPField(h, {
      key: "otp-readonly",
      onEmit: {
        Completed: (): undefined => undefined,
        Rejected: (): undefined => undefined,
        Updated: (): undefined => undefined,
      },
      props: {
        id: "otp-readonly",
        inputMode: "numeric",
        length: 6,
        readOnly: true,
        validationType: "numeric",
        value: Redacted.make("123456"),
      },
      view: (otpField) =>
        OTPFieldRoot(h, otpField).children(
          ...Arr.map([0, 1, 2, 3, 4, 5], (index) =>
            OTPFieldInput(h, otpField, {
              index,
              length: 6,
              size: "default",
            })
          )
        ),
    })
  );

const cover: KitView = (h) =>
  OTPField(h, {
    key: "otp-cover",
    onEmit: {
      Completed: (): undefined => undefined,
      Rejected: (): undefined => undefined,
      Updated: (): undefined => undefined,
    },
    props: {
      id: "otp-cover",
      inputMode: "numeric",
      length: 6,
      validationType: "numeric",
      value: Redacted.make("123456"),
    },
    view: (otpField) =>
      OTPFieldRoot(h, otpField).children(
        ...Arr.map([0, 1, 2, 3, 4, 5], (index) =>
          OTPFieldInput(h, otpField, { index, length: 6, size: "default" })
        )
      ),
  });

export const otpFieldPage: PartPage = {
  cover,
  files: ["otp-field"],
  group: "Inputs",
  icon: KeyRound,
  id: "otp-field",
  level: "parts",
  specimens: [
    {
      name: "interactive",
      note: "Type the six digits. The dash splits the two groups.",
      title: "Interactive",
      view: interactive,
    },
    { name: "sizes", title: "Sizes", view: sizes },
    { name: "states", title: "Disabled and read only", view: states },
  ],
  summary: "Six boxes for a one-time code.",
  title: "OTP field",
  usage: [
    {
      good: true,
      text: "One code, six boxes, numeric keypad.",
      view: (h) =>
        h.span.class("text-sm text-muted-foreground").children("Type 6 digits"),
    },
    {
      good: false,
      text: "A password in six boxes hides the letters.",
      view: (h) =>
        h.span
          .class("text-sm text-muted-foreground")
          .children("Password in six boxes"),
    },
  ],
};
