import type { KitPage } from "./kit-page.ts";
import { chartPage } from "./pages/blocks/chart.ts";
import { choiceRowsPage } from "./pages/blocks/choice-rows.ts";
import { confirmDialogPage } from "./pages/blocks/confirm-dialog.ts";
import { datePickerPage } from "./pages/blocks/date-picker.ts";
import { filtersPage } from "./pages/blocks/filters.ts";
import { formActionsPage } from "./pages/blocks/form-actions.ts";
import { formRowsPage } from "./pages/blocks/form-rows.ts";
import { listRowPage } from "./pages/blocks/list-row.ts";
import { loadStatesPage } from "./pages/blocks/load-states.ts";
import { pageFramePage } from "./pages/blocks/page-frame.ts";
import { pageNewsPage } from "./pages/blocks/page-news.ts";
import { pickersPage } from "./pages/blocks/pickers.ts";
import { progressCardPage } from "./pages/blocks/progress-card.ts";
import { shellPage } from "./pages/blocks/shell.ts";
import { stepsPage } from "./pages/blocks/steps.ts";
import { tilesPage } from "./pages/blocks/tiles.ts";
import { addInvoicePage } from "./pages/examples/add-invoice.ts";
import { addTaskPage } from "./pages/examples/add-task.ts";
import { approveInvoicePage } from "./pages/examples/approve-invoice.ts";
import { couldNotLoadPage } from "./pages/examples/could-not-load.ts";
import { findInListPage } from "./pages/examples/find-in-list.ts";
import { inviteSomeonePage } from "./pages/examples/invite-someone.ts";
import { loadingPage } from "./pages/examples/loading.ts";
import { monthReportPage } from "./pages/examples/month-report.ts";
import { noAccessPage } from "./pages/examples/no-access.ts";
import { nothingYetPage } from "./pages/examples/nothing-yet.ts";
import { shareFilePage } from "./pages/examples/share-file.ts";
import { signInPage } from "./pages/examples/sign-in.ts";
import { avatarPage } from "./pages/parts/avatar.ts";
import { badgePage } from "./pages/parts/badge.ts";
import { buttonGroupPage } from "./pages/parts/button-group.ts";
import { buttonPage } from "./pages/parts/button.ts";
import { calendarPage } from "./pages/parts/calendar.ts";
import { cardPage } from "./pages/parts/card.ts";
import { checkboxPage } from "./pages/parts/checkbox.ts";
import { comboboxPage } from "./pages/parts/combobox.ts";
import { dialogPage } from "./pages/parts/dialog.ts";
import { drawerPage } from "./pages/parts/drawer.ts";
import { emptyPage } from "./pages/parts/empty.ts";
import { fieldPage } from "./pages/parts/field.ts";
import { fileDropPage } from "./pages/parts/file-drop.ts";
import { inputPage } from "./pages/parts/input.ts";
import { kbdPage } from "./pages/parts/kbd.ts";
import { menuPage } from "./pages/parts/menu.ts";
import { otpFieldPage } from "./pages/parts/otp-field.ts";
import { popoverPage } from "./pages/parts/popover.ts";
import { progressPage } from "./pages/parts/progress.ts";
import { radioGroupPage } from "./pages/parts/radio-group.ts";
import { selectPage } from "./pages/parts/select.ts";
import { separatorPage } from "./pages/parts/separator.ts";
import { skeletonPage } from "./pages/parts/skeleton.ts";
import { stepperPage } from "./pages/parts/stepper.ts";
import { switchPage } from "./pages/parts/switch.ts";
import { tablePage } from "./pages/parts/table.ts";
import { textareaPage } from "./pages/parts/textarea.ts";
import { toastPage } from "./pages/parts/toast.ts";
import { wheelPage } from "./pages/parts/wheel.ts";
import { colourPage } from "./pages/style/colour.ts";
import { iconsPage } from "./pages/style/icons.ts";
import { typePage } from "./pages/style/type.ts";

/** Every page, in menu order. */
export const kitPages: readonly KitPage[] = [
  approveInvoicePage,
  addInvoicePage,
  monthReportPage,
  addTaskPage,
  findInListPage,
  inviteSomeonePage,
  signInPage,
  shareFilePage,
  nothingYetPage,
  couldNotLoadPage,
  noAccessPage,
  loadingPage,
  formRowsPage,
  choiceRowsPage,
  pickersPage,
  datePickerPage,
  formActionsPage,
  stepsPage,
  listRowPage,
  filtersPage,
  confirmDialogPage,
  loadStatesPage,
  chartPage,
  progressCardPage,
  shellPage,
  pageFramePage,
  pageNewsPage,
  tilesPage,
  buttonPage,
  buttonGroupPage,
  menuPage,
  inputPage,
  textareaPage,
  fieldPage,
  checkboxPage,
  radioGroupPage,
  switchPage,
  selectPage,
  comboboxPage,
  otpFieldPage,
  calendarPage,
  wheelPage,
  fileDropPage,
  avatarPage,
  badgePage,
  cardPage,
  emptyPage,
  progressPage,
  skeletonPage,
  separatorPage,
  tablePage,
  stepperPage,
  kbdPage,
  dialogPage,
  drawerPage,
  popoverPage,
  toastPage,
  colourPage,
  typePage,
  iconsPage,
];
