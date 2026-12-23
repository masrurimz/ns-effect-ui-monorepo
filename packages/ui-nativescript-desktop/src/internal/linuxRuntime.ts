/**
 * The GTK 4, GDK and GLib functions `@nativescript/linux` installs as globals
 * and `@nativescript/linux-napi` exports, typed for the ones the Linux host
 * and platform layers call. Widgets and other GObjects are opaque pointers.
 */

/** @internal */
export type GObject = unknown

/** @internal */
export interface InteropTypes {
  readonly pointer: unknown
  readonly int32: unknown
  readonly void: unknown
}

/** @internal */
export interface GtkApi {
  readonly interop?: {
    readonly types: InteropTypes
    callback(
      fn: () => number | undefined,
      signature: { readonly returns: unknown; readonly args: ReadonlyArray<unknown> }
    ): unknown
  } | undefined
  readonly gtk_init?: (() => void) | undefined
  readonly gtk_window_new: () => GObject
  readonly gtk_window_set_title?: ((window: GObject, title: string) => void) | undefined
  readonly gtk_window_set_default_size?: ((window: GObject, width: number, height: number) => void) | undefined
  readonly gtk_window_set_modal?: ((window: GObject, modal: number) => void) | undefined
  readonly gtk_window_set_transient_for?: ((window: GObject, parent: GObject) => void) | undefined
  readonly gtk_window_set_child: (window: GObject, child: GObject) => void
  readonly gtk_window_present: (window: GObject) => void
  readonly gtk_window_close?: ((window: GObject) => void) | undefined
  readonly gtk_window_destroy?: ((window: GObject) => void) | undefined
  readonly gtk_scrolled_window_new: () => GObject
  readonly gtk_scrolled_window_set_child: (scroller: GObject, child: GObject) => void
  readonly gtk_widget_add_css_class?: ((widget: GObject, cssClass: string) => void) | undefined
  readonly gtk_widget_set_can_target?: ((widget: GObject, canTarget: number) => void) | undefined
  readonly gtk_widget_set_overflow?: ((widget: GObject, overflow: number) => void) | undefined
  readonly gtk_widget_set_opacity?: ((widget: GObject, opacity: number) => void) | undefined
  readonly gtk_event_controller_focus_new?: (() => GObject) | undefined
  readonly gtk_gesture_click_new?: (() => GObject) | undefined
  readonly gtk_entry_grab_focus_without_selecting?: ((entry: GObject) => number) | undefined
  readonly gtk_event_controller_key_new?: (() => GObject) | undefined
  readonly gtk_widget_add_controller?: ((widget: GObject, controller: GObject) => void) | undefined
  readonly gtk_widget_set_size_request?: ((widget: GObject, width: number, height: number) => void) | undefined
  readonly gtk_widget_set_vexpand?: ((widget: GObject, expand: number) => void) | undefined
  readonly gtk_css_provider_new: () => GObject
  readonly gtk_css_provider_load_from_string?: ((provider: GObject, css: string) => void) | undefined
  readonly gtk_style_context_add_provider_for_display?:
    | ((display: GObject, provider: GObject, priority: number) => void)
    | undefined
  readonly gtk_fixed_new: () => GObject
  readonly gtk_fixed_put: (fixed: GObject, widget: GObject, x: number, y: number) => void
  readonly gtk_entry_new: () => GObject
  readonly gtk_entry_set_placeholder_text?: ((entry: GObject, text: string) => void) | undefined
  readonly gtk_editable_set_text?: ((editable: GObject, text: string) => void) | undefined
  readonly gtk_editable_get_text?: ((editable: GObject) => string) | undefined
  readonly gtk_entry_set_visibility?: ((entry: GObject, visible: number) => void) | undefined
  readonly gtk_widget_has_focus?: ((widget: GObject) => number) | undefined
  readonly gtk_widget_grab_focus?: ((widget: GObject) => void) | undefined
  readonly gtk_editable_get_position?: ((editable: GObject) => number) | undefined
  readonly gtk_editable_set_position?: ((editable: GObject, position: number) => void) | undefined
  readonly gtk_button_set_label?: ((button: GObject, label: string) => void) | undefined
  readonly gtk_scrolled_window_set_policy?: ((scroller: GObject, horizontal: number, vertical: number) => void) | undefined
  readonly gtk_scrolled_window_get_hadjustment?: ((scroller: GObject) => GObject) | undefined
  readonly gtk_adjustment_set_value?: ((adjustment: GObject, value: number) => void) | undefined
  readonly gtk_drawing_area_new?: (() => GObject) | undefined
  readonly gtk_drawing_area_set_draw_func?: ((area: GObject, fn: unknown, data: unknown, destroy: unknown) => void) | undefined
  readonly cairo_set_source_rgba?: ((cr: GObject, r: number, g: number, b: number, a: number) => void) | undefined
  readonly cairo_rectangle?: ((cr: GObject, x: number, y: number, width: number, height: number) => void) | undefined
  readonly cairo_arc?: ((cr: GObject, x: number, y: number, radius: number, angle1: number, angle2: number) => void) | undefined
  readonly cairo_fill?: ((cr: GObject) => void) | undefined
  readonly cairo_stroke?: ((cr: GObject) => void) | undefined
  readonly cairo_new_path?: ((cr: GObject) => void) | undefined
  readonly cairo_move_to?: ((cr: GObject, x: number, y: number) => void) | undefined
  readonly cairo_line_to?: ((cr: GObject, x: number, y: number) => void) | undefined
  readonly cairo_close_path?: ((cr: GObject) => void) | undefined
  readonly cairo_curve_to?: ((cr: GObject, x1: number, y1: number, x2: number, y2: number, x3: number, y3: number) => void) | undefined
  readonly cairo_save?: ((cr: GObject) => void) | undefined
  readonly cairo_restore?: ((cr: GObject) => void) | undefined
  readonly cairo_translate?: ((cr: GObject, x: number, y: number) => void) | undefined
  readonly cairo_rotate?: ((cr: GObject, angle: number) => void) | undefined
  readonly cairo_scale?: ((cr: GObject, x: number, y: number) => void) | undefined
  readonly cairo_set_line_width?: ((cr: GObject, width: number) => void) | undefined
  readonly cairo_select_font_face?: ((cr: GObject, family: string, slant: number, weight: number) => void) | undefined
  readonly cairo_set_font_size?: ((cr: GObject, size: number) => void) | undefined
  readonly cairo_show_text?: ((cr: GObject, text: string) => void) | undefined
  readonly gtk_button_new: () => GObject
  readonly gtk_button_set_child?: ((button: GObject, child: GObject) => void) | undefined
  readonly gtk_label_new: (text: string) => GObject
  readonly gtk_label_set_wrap?: ((label: GObject, wrap: number) => void) | undefined
  readonly gtk_label_set_wrap_mode?: ((label: GObject, mode: number) => void) | undefined
  readonly gtk_label_set_ellipsize?: ((label: GObject, mode: number) => void) | undefined
  readonly gtk_label_set_xalign?: ((label: GObject, xalign: number) => void) | undefined
  readonly gtk_box_new: (orientation: number, spacing: number) => GObject
  readonly gtk_box_append?: ((box: GObject, child: GObject) => void) | undefined
  readonly gdk_display_get_default?: (() => GObject) | undefined
  readonly gdk_display_get_clipboard?: ((display: GObject) => GObject) | undefined
  readonly gdk_clipboard_set_text?: ((clipboard: GObject, text: string) => void) | undefined
  readonly g_signal_connect_data: (
    instance: GObject,
    signal: string,
    callback: unknown,
    data: unknown,
    destroy: unknown,
    flags: number
  ) => number
  readonly g_signal_handler_disconnect?: ((instance: GObject, handlerId: number) => void) | undefined
  /** `@nativescript/linux-napi` only: runs the GLib main loop until `stopGLib`. */
  readonly runGLib?: (() => void) | undefined
  readonly stopGLib?: (() => void) | undefined
}

let napiModule: Partial<GtkApi> | undefined

/**
 * Makes `@nativescript/linux-napi`'s exports the GTK functions the platform
 * layers call, for a process where they are not globals.
 *
 * @internal
 */
export const useGtkModule = (module: Partial<GtkApi> | undefined): void => {
  napiModule = module
}

/** @internal */
export const gtkFunction = <K extends keyof GtkApi>(name: K): GtkApi[K] | undefined =>
  (napiModule !== undefined && name in napiModule ? napiModule[name] : undefined) ??
    (globalThis as unknown as Partial<GtkApi>)[name]

/** The GTK functions the V8 runtime installs, when it runs. @internal */
export const gtkGlobals = (): GtkApi | undefined => {
  const g = globalThis as unknown as Partial<GtkApi>
  return typeof g.gtk_window_new === "function" ? g as GtkApi : undefined
}
