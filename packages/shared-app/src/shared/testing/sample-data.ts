import type {
  InvoiceSummary,
  ProjectSummary,
  Task,
  TeamView,
  WorkspaceSummary,
} from "@ns-effect-ui/domain";
import { DateTime } from "effect";
import * as Arr from "effect/Array";
import * as Str from "effect/String";

import { fileSeed, invoiceSeed } from "./money-test-api.ts";
import type { FileSeed } from "./money-test-api.ts";
import { projectSeed, taskSeed, teamSeed } from "./project-test-api.ts";

export const sampleProjectId = "lestari";

export const sampleTenantId = "sample";

export const sampleUser = {
  email: "dewi@example.com",
  name: "Dewi Lestari",
} as const;

export const sampleWorkspace: WorkspaceSummary = {
  hue: "violet",
  name: "Studio Lestari",
  roleKey: "chair",
  tenantId: sampleTenantId,
};

export const sampleBudget = 50_000_000;

const isoDay = (now: DateTime.Utc, days: number): string =>
  Str.slice(0, 10)(DateTime.formatIso(DateTime.add(now, { days })));

export const sampleProjects = (
  now: DateTime.Utc
): readonly ProjectSummary[] => [
  projectSeed({
    endsOn: isoDay(now, 75),
    hue: "honey",
    id: sampleProjectId,
    invoicesWaiting: 3,
    name: "Rumah Lestari",
    note: "House renovation",
    startsOn: isoDay(now, -30),
  }),
  projectSeed({
    endsOn: isoDay(now, 40),
    hue: "blue",
    id: "senja",
    invoicesWaiting: 0,
    name: "Kopi Senja",
    note: "Coffee bar fit-out",
    startsOn: isoDay(now, -12),
  }),
];

const extraRejectedSuppliers = [
  "Aluminium Amerta",
  "Atap Angkasa",
  "Bata Berkah",
  "Batu Barokah",
  "Besi Baja",
  "Besi Bersama",
  "Cat Cemerlang",
  "Cat Ceria",
  "Dinding Damai",
  "Engsel Emas",
  "Genteng Garuda",
  "Gipsum Gita",
  "Kaca Karya",
  "Kayu Kharisma",
  "Keramik Kencana",
  "Kunci Kencana",
  "Lampu Laras",
  "Listrik Lestari",
  "Papan Puncak",
  "Pasir Permata",
  "Paving Pelita",
  "Pipa Platinum",
  "Pompa Purna",
  "Saluran Satria",
  "Semen Sentosa",
  "Seng Sinar",
  "Tangki Tirta",
  "Ubin Utama",
  "Ventilasi Vista",
] as const;

export const sampleInvoices = (
  now: DateTime.Utc
): readonly InvoiceSummary[] => [
  invoiceSeed({
    amount: 12_500_000,
    canDecide: true,
    id: "invoice-jaya",
    issuedOn: isoDay(now, 0),
    projectId: sampleProjectId,
  }),
  invoiceSeed({
    amount: 4_500_000,
    canDecide: true,
    category: "labour",
    id: "invoice-asep",
    issuedOn: isoDay(now, 0),
    projectId: sampleProjectId,
    supplier: "Pak Asep",
  }),
  invoiceSeed({
    amount: 8_900_000,
    canDecide: true,
    id: "invoice-granito",
    issuedOn: isoDay(now, -1),
    projectId: sampleProjectId,
    supplier: "Granito Jaya",
  }),
  invoiceSeed({
    amount: 6_200_000,
    category: "labour",
    decidedAt: DateTime.subtract(now, { days: 8 }),
    decidedBy: sampleUser.name,
    id: "invoice-listrik",
    issuedOn: isoDay(now, -9),
    projectId: sampleProjectId,
    status: "approved",
    supplier: "Listrik Mandiri",
  }),
  invoiceSeed({
    amount: 2_150_000,
    decidedAt: DateTime.subtract(now, { days: 10 }),
    decidedBy: sampleUser.name,
    id: "invoice-kita",
    issuedOn: isoDay(now, -11),
    projectId: sampleProjectId,
    status: "rejected",
    supplier: "Toko Kita",
  }),
  ...Arr.map(extraRejectedSuppliers, (supplier, index) =>
    invoiceSeed({
      amount: 175_000 + index * 25_000,
      decidedAt: DateTime.subtract(now, { days: 15 + index }),
      decidedBy: sampleUser.name,
      id: `invoice-extra-${index + 1}`,
      issuedOn: isoDay(now, -14 - index),
      projectId: sampleProjectId,
      status: "rejected",
      supplier,
    })
  ),
];

export const sampleTasks = (now: DateTime.Utc): readonly Task[] => [
  taskSeed({
    createdAt: now,
    dueAt: DateTime.add(now, { hours: 2 }),
    id: "task-tiles",
    orgId: sampleProjectId,
    priority: "high",
    tag: "Materials",
    title: "Choose the bathroom tiles",
  }),
  taskSeed({
    createdAt: now,
    dueAt: DateTime.add(now, { days: 1 }),
    id: "task-lamps",
    orgId: sampleProjectId,
    tag: "Materials",
    title: "Order the kitchen lamps",
  }),
  taskSeed({
    createdAt: now,
    dueAt: DateTime.subtract(now, { days: 2 }),
    id: "task-permit",
    orgId: sampleProjectId,
    tag: "Paperwork",
    title: "Send the building permit",
  }),
  taskSeed({
    createdAt: now,
    done: true,
    id: "task-paint",
    orgId: sampleProjectId,
    priority: "low",
    tag: "Site",
    title: "Agree on the paint colour",
  }),
];

export const sampleFiles = (now: DateTime.Utc): readonly FileSeed[] => [
  fileSeed({
    createdAt: now,
    id: "file-contract",
    name: "Kontrak renovasi.pdf",
    projectId: sampleProjectId,
    size: 2_400_000,
  }),
  fileSeed({
    createdAt: DateTime.subtract(now, { days: 3 }),
    id: "file-roof",
    mime: "image/jpeg",
    name: "Atap depan.jpg",
    projectId: sampleProjectId,
    size: 840_000,
  }),
];

export const sampleTeam: TeamView = teamSeed();
