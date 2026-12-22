import assert from "node:assert/strict";
import { after, before, test } from "node:test";
import { prisma } from "../src/lib/prisma.js";
import { Client, coupleMember, resetDatabase, startServer } from "./helpers.js";

// A day's dates share one album, so a second album on the same day is refused.

let server: Awaited<ReturnType<typeof startServer>>;
let a: Client;
let b: Client;

before(async () => {
  await resetDatabase();
  server = await startServer();
  a = await coupleMember(server.baseUrl, "day-a@test.local");
  b = await coupleMember(server.baseUrl, "day-b@test.local");
});

after(async () => {
  await server?.close();
  await prisma.$disconnect();
});

test("a day can have only one album", async () => {
  await a.ok("POST", "/albums", { title: "First", albumDate: "2026-09-01" });
  const res = await a.request("POST", "/albums", { title: "Second", albumDate: "2026-09-01" });
  assert.equal(res.status, 409);
  assert.equal(res.body.code, "ALBUM_EXISTS");
});

test("moving an album onto a day that has one is refused, keeping its own day is not", async () => {
  await a.ok("POST", "/albums", { title: "Taken", albumDate: "2026-09-02" });
  const album = await a.ok("POST", "/albums", { title: "Mover", albumDate: "2026-09-03" });
  const res = await a.request("PATCH", `/albums/${album.id}`, { albumDate: "2026-09-02" });
  assert.equal(res.status, 409);
  assert.equal(res.body.code, "ALBUM_EXISTS");
  await a.ok("PATCH", `/albums/${album.id}`, { title: "Renamed", albumDate: "2026-09-03" });
});

test("another couple's album doesn't take the day", async () => {
  await a.ok("POST", "/albums", { title: "A's", albumDate: "2026-09-04" });
  await b.ok("POST", "/albums", { title: "B's", albumDate: "2026-09-04" });
});

test("a trip album takes every day in its range", async () => {
  const trip = await a.ok("POST", "/albums", { title: "Trip", albumDate: "2026-09-10", albumEndDate: "2026-09-12" });
  assert.equal(trip.albumEndDate, "2026-09-12");
  for (const day of ["2026-09-10", "2026-09-11", "2026-09-12"]) {
    const res = await a.request("POST", "/albums", { title: "Inside", albumDate: day });
    assert.equal(res.status, 409, day);
  }
  const overlapping = await a.request("POST", "/albums", { title: "Overlap", albumDate: "2026-09-08", albumEndDate: "2026-09-10" });
  assert.equal(overlapping.status, 409);
  await a.ok("POST", "/albums", { title: "Before", albumDate: "2026-09-08", albumEndDate: "2026-09-09" });
  await a.ok("POST", "/albums", { title: "After", albumDate: "2026-09-13" });
});

test("a one-day album reports its day as both ends, and a range can't run backwards", async () => {
  const day = await a.ok("POST", "/albums", { title: "Day", albumDate: "2026-09-20", albumEndDate: "2026-09-20" });
  assert.equal(day.albumEndDate, "2026-09-20");
  const backwards = await a.request("POST", "/albums", { title: "Back", albumDate: "2026-09-25", albumEndDate: "2026-09-24" });
  assert.equal(backwards.status, 400);
});

test("stretching an album over a taken day is refused, and null shrinks it back to one day", async () => {
  await a.ok("POST", "/albums", { title: "Taken", albumDate: "2026-09-28" });
  const album = await a.ok("POST", "/albums", { title: "Stretch", albumDate: "2026-09-26" });
  const res = await a.request("PATCH", `/albums/${album.id}`, { albumEndDate: "2026-09-28" });
  assert.equal(res.status, 409);
  const stretched = await a.ok("PATCH", `/albums/${album.id}`, { albumEndDate: "2026-09-27" });
  assert.equal(stretched.albumEndDate, "2026-09-27");
  const shrunk = await a.ok("PATCH", `/albums/${album.id}`, { albumEndDate: null });
  assert.equal(shrunk.albumEndDate, "2026-09-26");
});

test("monthly albums cover their month without taking its days", async () => {
  await a.ok("POST", "/albums", { title: "Date in Nov", albumDate: "2026-11-05" });
  const home = await a.ok("POST", "/albums", { title: "Home, November", albumMonth: "2026-11" });
  assert.equal(home.monthly, true);
  assert.equal(home.albumDate, "2026-11-01");
  assert.equal(home.albumEndDate, "2026-11-30");
  // Another monthly album and another date in the same month still fit.
  await a.ok("POST", "/albums", { title: "Usual cafe, November", albumMonth: "2026-11" });
  await a.ok("POST", "/albums", { title: "Date later in Nov", albumDate: "2026-11-20" });
  const both = await a.request("POST", "/albums", { title: "Both", albumDate: "2026-11-21", albumMonth: "2026-11" });
  assert.equal(both.status, 400);
  const neither = await a.request("POST", "/albums", { title: "Neither" });
  assert.equal(neither.status, 400);

  const feb = await a.ok("PATCH", `/albums/${home.id}`, { albumMonth: "2027-02" });
  assert.equal(feb.albumEndDate, "2027-02-28");
  const endOnly = await a.request("PATCH", `/albums/${home.id}`, { albumEndDate: "2027-02-10" });
  assert.equal(endOnly.status, 400);
  // Back to a dated album, which takes its day again.
  const taken = await a.request("PATCH", `/albums/${home.id}`, { albumDate: "2026-11-05" });
  assert.equal(taken.status, 409);
  const dated = await a.ok("PATCH", `/albums/${home.id}`, { albumDate: "2027-02-14" });
  assert.equal(dated.monthly, false);
  assert.equal(dated.albumEndDate, "2027-02-14");
});

test("a trip keeps each photo stop's time and falls back to noon for a manually picked place", async () => {
  const cafe = await a.ok("POST", "/places", { name: "Morning cafe", category: "CAFE", status: "WISH" });
  const park = await a.ok("POST", "/places", { name: "Park", category: "TOUR" });
  const hotel = await a.ok("POST", "/places", { name: "Hotel", category: "HOTEL" });
  const album = await a.ok("POST", "/albums", {
    title: "Two days",
    albumDate: "2026-10-01",
    albumEndDate: "2026-10-02",
    placeIds: [hotel.id, park.id, cafe.id],
    visitAt: "2026-10-01T12:00:00+09:00",
    visitAtByPlace: {
      [cafe.id]: "2026-10-01T00:05:00+09:00",
      [park.id]: "2026-10-02T15:30:00+09:00",
    },
  });
  const records = await prisma.dateRecord.findMany({ where: { albumId: album.id }, orderBy: { scheduledAt: "asc" } });
  assert.deepEqual(records.map((r) => [r.placeId, r.scheduledAt.toISOString()]), [
    [cafe.id, "2026-09-30T15:05:00.000Z"],
    [hotel.id, "2026-10-01T03:00:00.000Z"],
    [park.id, "2026-10-02T06:30:00.000Z"],
  ]);
  assert.equal((await a.ok("GET", `/places/${cafe.id}`)).status, "VISITED");
});

test("photo times must be valid and belong to the album and its selected places", async () => {
  const cafe = await a.ok("POST", "/places", { name: "Quiet cafe", category: "CAFE" });
  for (const visitAtByPlace of [
    { [cafe.id]: "2026-11-01T00:05:00+09:00" },
    { [cafe.id]: "not a date" },
    { [cafe.id + 1]: "2026-10-01T15:30:00+09:00" },
  ]) {
    const res = await a.request("POST", "/albums", {
      title: "October", albumMonth: "2026-10", placeIds: [cafe.id], visitAt: "2026-10-01T12:00:00+09:00", visitAtByPlace,
    });
    assert.equal(res.status, 400);
    assert.equal(res.body.code, "INVALID_REQUEST");
  }
});

test("a monthly album holds the month's visits and new ones on a day of the month", async () => {
  const cafe = await a.ok("POST", "/places", { name: "Corner cafe", category: "CAFE" });
  const park = await a.ok("POST", "/places", { name: "River park", category: "TOUR" });
  const visit = await a.ok("POST", "/records", {
    type: "RECORD",
    scheduledAt: "2026-12-07T15:00:00+09:00",
    category: "CAFE",
    placeId: cafe.id,
  });
  const album = await a.ok("POST", "/albums", {
    title: "December bits",
    albumMonth: "2026-12",
    recordIds: [visit.id],
    placeIds: [park.id],
    visitAt: "2026-12-19T12:00:00+09:00",
  });
  assert.equal(album.monthly, true);
  assert.equal(album.recordIds.length, 2);
  assert.ok(album.recordIds.includes(visit.id));
  const parkVisit = await prisma.dateRecord.findFirstOrThrow({ where: { placeId: park.id } });
  assert.equal(parkVisit.albumId, album.id);
  assert.equal(parkVisit.scheduledAt.toISOString(), "2026-12-19T03:00:00.000Z");

  // Unchecking a visit on edit lets it go back to being free for a day album.
  const edited = await a.ok("PATCH", `/albums/${album.id}`, { recordIds: [parkVisit.id] });
  assert.deepEqual(edited.recordIds, [parkVisit.id]);
  const freed = await prisma.dateRecord.findUniqueOrThrow({ where: { id: visit.id } });
  assert.equal(freed.albumId, null);
});
