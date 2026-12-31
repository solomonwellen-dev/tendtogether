import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { expect, test, type Browser, type Page } from "@playwright/test";
import pg from "pg";
import Stripe from "stripe";
const db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
test.afterAll(() => db.end());
let n = 0;
const nav = (p: Page, tab: string) => p.getByRole("navigation").getByRole("link", { name: tab }).click();
// Each person gets their own address, because sign-ups are limited per address.
let ip = 0;
const person = async (b: Browser) => { const c = await b.newContext({ extraHTTPHeaders: { "x-forwarded-for": `10.${process.pid % 250}.${process.pid >> 8 & 255}.${++ip}` }, timezoneId: "America/Los_Angeles", viewport: { width: 390, height: 844 } }); const p = await c.newPage(); p.on("dialog", (d) => d.accept()); return p; };
async function register(p: Page, name: string, from = "/signup") {
  await p.goto(from);
  if (from !== "/signup") await p.getByRole("link", { name: "Create an account to join" }).click();
  const email = `${name.toLowerCase()}${process.pid}-${++n}@example.com`;
  await p.getByLabel("Your first name").fill(name); await p.getByLabel("Email").fill(email);
  await p.getByLabel(/^Password/).fill("correct horse battery"); await p.getByRole("button", { name: "Create account" }).click();
  return email;
}
async function start(b: Browser, name: string, who = "Mom") {
  const p = await person(b), email = await register(p, name);
  await p.getByLabel("Their name").fill(who); await expect(p.getByLabel("Their time zone")).toHaveValue("America/Los_Angeles");
  await p.getByRole("button", { name: "Start the circle" }).click(); await expect(p).toHaveURL(/\/c\//);
  return { p, email, id: p.url().split("/c/")[1] };
}
async function invite(p: Page) { await nav(p, "Family"); await p.getByRole("button", { name: "Create invite link" }).click(); return (await p.locator(".code").innerText()).trim(); }
async function join(b: Browser, name: string, link: string) { const p = await person(b); await register(p, name, link); await p.getByRole("button", { name: `Join as ${name}` }).click(); await expect(p).toHaveURL(/\/c\//); return p; }
const add = async (p: Page, what: string) => { await p.getByLabel("What’s needed?").fill(what); await p.getByRole("button", { name: "Add task" }).click(); await expect(p.getByText(`Added “${what}”`)).toBeVisible(); };

test("a family shares tasks across two phones", async ({ browser }) => {
  const sam = await start(browser, "Sam"), link = await invite(sam.p), ben = await join(browser, "Ben", link);
  await nav(sam.p, "Tasks"); await add(sam.p, "Drive Mom");
  await expect(sam.p.getByRole("heading", { name: "Tomorrow still needs someone" })).toBeVisible();
  // Ben's phone updates without a reload.
  await expect(ben.getByRole("button", { name: "I’ll do it: Drive Mom" })).toBeVisible({ timeout: 20_000 });
  await ben.getByRole("button", { name: "I’ll do it: Drive Mom" }).click(); await expect(ben.getByText("you’re on it")).toBeVisible();
  // Sam's screen still shows it as open; tapping must not take it from Ben.
  await sam.p.getByRole("button", { name: "I’ll do it: Drive Mom" }).click({ timeout: 3000 }).catch(() => {});
  await expect(sam.p.getByText("Ben is on it")).toBeVisible({ timeout: 20_000 });
  await ben.getByLabel("Done: Drive Mom").click(); await ben.getByLabel(/Anything the family/).fill("New pill, <b>daily</b>"); await ben.getByRole("button", { name: "Finish task" }).click();
  await expect(ben.getByText("done by Ben")).toBeVisible();
  await nav(sam.p, "Notes"); await expect(sam.p.getByText("Drive Mom: New pill, <b>daily</b>")).toBeVisible();
  // Leaving hands unfinished tasks back and closes the door.
  await add(ben, "Groceries"); await ben.getByRole("button", { name: "I’ll do it: Groceries" }).click(); await expect(ben.getByText("you’re on it")).toBeVisible();
  await nav(sam.p, "Family"); await sam.p.getByRole("button", { name: "Remove Ben" }).click(); await expect(sam.p.getByText("Ben", { exact: true })).toHaveCount(0); await expect(sam.p.getByText("Sam (you)").first()).toBeVisible();
  await ben.goto(`/c/${sam.id}`); await expect(ben.getByText("Nothing here")).toBeVisible();
  await ben.goto(link); await expect(ben.getByText("This invite has expired")).toBeVisible();
  await nav(sam.p, "Tasks"); await expect(sam.p.getByRole("button", { name: "I’ll do it: Groceries" })).toBeVisible();
});

test("a dose can only be recorded once", async ({ browser }) => {
  const sam = await start(browser, "Sam"), ben = await join(browser, "Ben", await invite(sam.p));
  await nav(sam.p, "Meds"); await sam.p.getByLabel("Name and dose").fill("Blood pressure pill"); await sam.p.getByLabel("Time due").fill("08:00"); await sam.p.getByRole("button", { name: "Add medicine" }).click();
  await expect(sam.p.getByText("Due at 8:00 AM")).toBeVisible(); await nav(ben, "Meds");
  const give = (p: Page) => p.getByRole("button", { name: /^Given: Blood/ });
  await expect(give(ben)).toBeVisible(); await Promise.all([give(sam.p).click(), give(ben).click()]);
  for (const p of [sam.p, ben]) await expect(p.getByText(/Given by \w+ at/)).toBeVisible();
  const r = await db.query("SELECT count(*)::int n FROM doses d JOIN meds m ON m.id=d.med_id WHERE circle_id=$1", [sam.id]); expect(r.rows[0].n).toBe(1);
  // Only the person who recorded it can undo it.
  expect((await sam.p.getByRole("button", { name: /^Undo/ }).count()) + (await ben.getByRole("button", { name: /^Undo/ }).count())).toBe(1);
});

test("strangers see nothing, and logging back in works", async ({ browser }) => {
  const a = await start(browser, "Ana"), b = await start(browser, "Bob", "Dad");
  await add(a.p, "Private thing");
  for (const t of ["", "/meds", "/notes", "/family"]) { await b.p.goto(`/c/${a.id}${t}`); await expect(b.p.getByText("Nothing here")).toBeVisible(); }
  await nav(a.p, "Family"); await a.p.getByRole("button", { name: "Log out" }).click(); await expect(a.p).toHaveURL(/login/);
  await a.p.goto(`/c/${a.id}`); await expect(a.p).toHaveURL(/login/);
  await a.p.getByLabel("Email").fill(a.email); await a.p.getByLabel("Password").fill("wrong wrong wrong"); await a.p.getByRole("button", { name: "Log in" }).click(); await expect(a.p.getByText("don’t match")).toBeVisible();
  await a.p.getByLabel("Password").fill("correct horse battery"); await a.p.getByRole("button", { name: "Log in" }).click(); await expect(a.p.getByText("Private thing").first()).toBeVisible();
  await nav(a.p, "Family"); await a.p.getByRole("button", { name: "Delete this circle" }).click(); await expect(a.p).toHaveURL(/\/new/);
  await a.p.getByRole("button", { name: "Delete my account" }).click(); await expect(a.p).toHaveURL(/signup/);
  expect((await db.query("SELECT 1 FROM users WHERE email=$1", [a.email])).rowCount).toBe(0);
  await b.p.goto("/"); await nav(b.p, "Family"); await b.p.getByRole("button", { name: "Delete my account" }).click(); await expect(b.p.getByText(/Delete the circle you started first/)).toBeVisible();
  expect((await db.query("SELECT 1 FROM tasks WHERE circle_id=$1", [a.id])).rowCount).toBe(0);
});

test("30-day trial: the whole family joins, then it pauses until Stripe confirms payment", async ({ browser, request }) => {
  const sam = await start(browser, "Sam"), link = await invite(sam.p), ben = await join(browser, "Ben", link); await join(browser, "Rosa", link);
  await sam.p.reload(); await expect(sam.p.getByText("Your free trial has 30 days left.")).toBeVisible();
  await nav(ben, "Family"); await expect(ben.getByText("Sam started this circle and can turn on the plan.")).toBeVisible();
  await nav(sam.p, "Meds"); await sam.p.getByLabel("Name and dose").fill("Pill"); await sam.p.getByLabel("Time due").fill("08:00"); await sam.p.getByRole("button", { name: "Add medicine" }).click(); await expect(sam.p.getByText("Added Pill")).toBeVisible();
  await nav(sam.p, "Tasks"); await add(sam.p, "Ride"); await add(sam.p, "Bins");
  await sam.p.getByRole("button", { name: "I’ll do it: Bins" }).click(); await expect(sam.p.getByText("you’re on it")).toBeVisible();
  const ends = (t: string) => db.query("UPDATE circles SET trial_ends=now()+$2::interval WHERE id=$1", [sam.id, t]);
  await ends("3 days"); await sam.p.reload(); await expect(sam.p.getByText("ends in 3 days")).toBeVisible();
  await expect(ben.getByRole("navigation")).toBeVisible(); await nav(ben, "Tasks"); await ben.getByLabel("What’s needed?").fill("Sneaky");
  await ends("-1 minute");
  await ben.getByRole("button", { name: "Add task" }).click(); await expect(ben.getByRole("alert").or(ben.getByText("Your free trial has ended")).first()).toBeVisible(); // refused by the server, not only hidden
  expect((await db.query("SELECT 1 FROM tasks WHERE circle_id=$1 AND what='Sneaky'", [sam.id])).rowCount).toBe(0);
  await sam.p.reload(); await expect(sam.p.getByText("Your free trial has ended")).toBeVisible(); await expect(sam.p.getByRole("button", { name: /^I’ll do it/ })).toHaveCount(0);
  await sam.p.getByLabel("Done: Bins").click(); await sam.p.getByRole("button", { name: "Finish task" }).click(); await expect(sam.p.getByText("done by Sam")).toBeVisible();
  await nav(sam.p, "Meds"); await sam.p.getByRole("button", { name: /^Given: Pill/ }).click(); await expect(sam.p.getByText(/Given by you/)).toBeVisible();
  const lee = await person(browser); await register(lee, "Lee", link); await lee.getByRole("button", { name: "Join as Lee" }).click(); await expect(lee.getByText(/free trial has ended/)).toBeVisible();
  const send = async (type: string, object: object, secret = "whsec_test") => {
    const payload = JSON.stringify({ id: "evt_1", object: "event", type, data: { object } });
    return (await request.post("/api/stripe/webhook", { data: payload, headers: { "content-type": "application/json", "stripe-signature": new Stripe("sk_test_x").webhooks.generateTestHeaderString({ payload, secret }) } })).status();
  };
  const paid = { mode: "subscription", client_reference_id: sam.id, customer: `cus_${sam.id}` };
  expect(await send("checkout.session.completed", paid, "whsec_forged")).toBe(400); expect(await send("checkout.session.completed", paid)).toBe(200);
  await lee.getByRole("button", { name: "Join as Lee" }).click(); await expect(lee).toHaveURL(/\/c\//); await expect(lee.getByRole("button", { name: "I’ll do it: Ride" })).toBeVisible();
  await send("customer.subscription.deleted", { customer: `cus_${sam.id}`, status: "canceled" });
  await lee.reload(); await expect(lee.getByText("Your free trial has ended")).toBeVisible();
});

test("password reset by email", async ({ browser }) => {
  const mail: { to: string[]; text: string }[] = [];
  const server = createServer((req, res) => { let b = ""; req.on("data", (d) => (b += d)).on("end", () => { const m = JSON.parse(b); if (m.subject.startsWith("Reset")) mail.push(m); res.end("{}"); }); }).listen(3201);
  try {
    const sam = await start(browser, "Sam"), p = await person(browser);
    const ask = async (email: string) => { await p.goto("/login"); await p.getByRole("link", { name: "Forgot your password?" }).click(); await expect(p.getByRole("button", { name: "Send link" })).toBeVisible(); await p.getByLabel("Email").fill(email); await p.getByRole("button", { name: "Send link" }).click(); await expect(p.getByText(/If that email has an account/)).toBeVisible(); };
    await ask("nobody@example.com"); await ask(sam.email); await expect.poll(() => mail.length).toBe(1);
    expect(mail[0].to).toEqual([sam.email]);
    const link = mail[0].text.match(/http:\S+\/reset\/\S+/)![0];
    const set = async (pw: string) => { await p.goto(link); await p.getByLabel(/New password/).fill(pw); await p.getByRole("button", { name: "Save password" }).click(); };
    await set("a brand new password"); await expect(p).toHaveURL(/\/c\//);
    await sam.p.goto(`/c/${sam.id}`); await expect(sam.p).toHaveURL(/login/); // other devices are logged out
    await set("second use of link"); await expect(p.getByText(/already used/)).toBeVisible();
    const login = async (pw: string) => { await sam.p.getByLabel("Email").fill(sam.email); await sam.p.getByLabel("Password").fill(pw); await sam.p.getByRole("button", { name: "Log in" }).click(); };
    await login("correct horse battery"); await expect(sam.p.getByText("don’t match")).toBeVisible(); await login("a brand new password"); await expect(sam.p).toHaveURL(/\/c\//);
    await ask(sam.email); await expect.poll(() => mail.length).toBe(2); await db.query("UPDATE password_resets SET expires_at=now()-interval '1 second'");
    await p.goto(mail[1].text.match(/http:\S+\/reset\/\S+/)![0]); await p.getByLabel(/New password/).fill("too late for this"); await p.getByRole("button", { name: "Save password" }).click(); await expect(p.getByText(/expired/)).toBeVisible();
    await ask(sam.email); await ask(sam.email); await p.waitForTimeout(500); expect(mail.length).toBe(3); // at most 3 an hour
  } finally { server.close(); }
});

test("the ranking counts finished tasks, shares ties, and resets each month", async ({ browser }) => {
  const sam = await start(browser, "Sam"), link = await invite(sam.p), ben = await join(browser, "Ben", link);
  await sam.p.goto(`/c/${sam.id}/family`); await expect(sam.p.getByText("No finished tasks yet this month.")).toBeVisible();
  const id = async (n: string) => (await db.query("SELECT u.id FROM users u JOIN members m ON m.user_id=u.id WHERE circle_id=$1 AND name=$2", [sam.id, n])).rows[0].id;
  const s = await id("Sam"), b = await id("Ben");
  const put = (who: string, n: number, ago: string) => db.query("INSERT INTO tasks (circle_id,what,day,claimed_by,done_at) SELECT $1,'x',current_date,$2,now()-$3::interval FROM generate_series(1,$4::int)", [sam.id, who, ago, n]);
  await put(s, 3, "40 days"); await put(s, 1, "0"); await put(b, 1, "0");
  const rows = sam.p.locator("section ol li");
  await sam.p.reload(); await expect(rows).toHaveText([/^1.*Sam \(you\)1 done$/, /^1.*Ben1 done$/]); // a tie
  await nav(ben, "Tasks"); await add(ben, "Dishes"); await ben.getByRole("button", { name: "I’ll do it: Dishes" }).click(); await ben.getByLabel("Done: Dishes").click(); await ben.getByRole("button", { name: "Finish task" }).click(); await expect(ben.getByText("done by Ben").first()).toBeVisible();
  await sam.p.reload(); await expect(rows).toHaveText([/^1.*Ben2 done$/, /^2.*Sam \(you\)1 done$/]);
  await sam.p.getByRole("link", { name: "All time" }).click(); await expect(rows).toHaveText([/^1.*Sam \(you\)4 done$/, /^2.*Ben2 done$/]);
  await sam.p.screenshot({ path: process.env.SHOT ?? "test-results/ranking.png" });
});

test("reporting and blocking", async ({ browser }) => {
  const sam = await start(browser, "Sam"), link = await invite(sam.p), ben = await join(browser, "Ben", link), rosa = await join(browser, "Rosa", link);
  const post = async (p: Page, t: string) => { await nav(p, "Notes"); await p.getByLabel("Share an update").fill(t); await p.getByRole("button", { name: "Post note" }).click(); };
  await post(ben, "go kill yourself"); await expect(ben.getByText("words that aren’t allowed")).toBeVisible();
  await post(ben, "First note"); await expect(ben.getByText("Posted.")).toBeVisible(); await post(ben, "Second note"); await expect(ben.getByText("Second note", { exact: true })).toBeVisible();
  await nav(sam.p, "Notes"); await sam.p.getByRole("listitem").filter({ hasText: "First note" }).getByRole("button", { name: "Report note by Ben" }).click();
  await expect(sam.p.getByText("First note")).toHaveCount(0); await expect(sam.p.getByText("Second note")).toBeVisible();
  await nav(rosa, "Notes"); await expect(rosa.getByText("First note")).toBeVisible(); // others still see it until it's reviewed
  await nav(sam.p, "Family"); await sam.p.getByText("Report or block Ben").click(); await sam.p.getByLabel("What happened?").first().fill("Rude"); await sam.p.getByRole("button", { name: "Send report" }).first().click(); await expect(sam.p.getByText("within 24 hours")).toBeVisible();
  await sam.p.getByRole("button", { name: "Block Ben", exact: true }).click(); await expect(sam.p.getByText("Ben is blocked")).toBeVisible();
  await nav(sam.p, "Notes"); await expect(sam.p.getByLabel("Share an update")).toBeVisible(); await expect(sam.p.getByText("Second note")).toHaveCount(0);
  const { rows } = await db.query("SELECT r.id, r.body FROM reports r JOIN members m ON m.user_id=reporter_id WHERE m.circle_id=$1 ORDER BY r.created_at", [sam.id]); expect(rows.map((r) => r.body)).toEqual(["First note", "Rude"]);
  // The person who runs the app locks Ben out.
  const run = (...a: string[]) => execFileSync("node", ["scripts/reports.mjs", ...a], { env: { ...process.env, DATABASE_URL: process.env.TEST_DATABASE_URL }, encoding: "utf8" });
  expect(run()).toContain("Rude"); run("delete-note", rows[0].id); run("lock-out", rows[1].id);
  await ben.goto(`/c/${sam.id}`); await expect(ben).toHaveURL(/login/); await rosa.reload(); await expect(rosa.getByText("Second note")).toBeVisible(); await expect(rosa.getByText("First note")).toHaveCount(0);
  await nav(rosa, "Family"); await expect(rosa.getByText("Ben", { exact: true })).toHaveCount(0);
});

test("inside the iPhone app", async ({ browser }) => {
  const c = await browser.newContext({ timezoneId: "America/Los_Angeles", viewport: { width: 390, height: 844 }, userAgent: "Mozilla/5.0 (iPhone) TendTogetherApp/1.0" });
  // Stands in for the phone: answers the same calls Capacitor's iPhone side does.
  await c.addInitScript((token) => {
    type W = { webkit?: unknown; Capacitor?: unknown; calls: string[]; fire: (e: string, d: unknown) => void };
    const w = window as unknown as W, on: Record<string, ((d: unknown) => void)[]> = {}, m = (name: string) => ({ name, rtype: "promise" }), listen = [{ name: "addListener", rtype: "callback" }, m("removeListener")];
    w.calls = []; w.fire = (e, d) => on[e]?.forEach((f) => f(d)); w.webkit = { messageHandlers: { bridge: {} } };
    w.Capacitor = {
      PluginHeaders: [{ name: "PushNotifications", methods: [...["checkPermissions", "requestPermissions", "register", "unregister"].map(m), ...listen] }, { name: "App", methods: listen }, { name: "Haptics", methods: [m("notification")] }, { name: "Share", methods: [m("share")] }],
      nativePromise: async (p: string, f: string, o: { text?: string }) => { w.calls.push(`${p}.${f} ${o?.text ?? ""}`); if (f === "register") setTimeout(() => w.fire("registration", { value: token }), 50); return f.endsWith("Permissions") ? { receive: "granted" } : {}; },
      nativeCallback: (_p: string, _f: string, o: { eventName: string }, cb: (d: unknown) => void) => { (on[o.eventName] ??= []).push(cb); return Promise.resolve("1"); },
    };
  }, randomBytes(32).toString("hex"));
  const p = await c.newPage(); p.on("dialog", (d) => d.accept());
  await p.goto("/"); await expect(p.getByRole("link", { name: "Start a circle" })).toBeVisible(); await expect(p.getByText("$8")).toHaveCount(0);
  await register(p, "Sam"); await p.getByLabel("Their name").fill("Mom"); await p.getByRole("button", { name: "Start the circle" }).click(); await expect(p).toHaveURL(/\/c\//);
  const base = p.url(); await nav(p, "Family"); await p.getByRole("button", { name: "Create invite link" }).click();
  await p.getByRole("button", { name: "Send invite" }).click(); expect(await p.evaluate(() => (window as unknown as { calls: string[] }).calls.join())).toContain("Share.share Help me care for Mom.");
  await expect(p.getByRole("heading", { name: "Family plan" })).toHaveCount(0); await expect(p.getByText("$8")).toHaveCount(0);
  await p.getByRole("button", { name: "Turn on alerts" }).click(); await expect(p.getByText("Alerts are on for this device.")).toBeVisible();
  const phones = async () => (await db.query("SELECT token FROM iphones i JOIN members m USING (user_id) WHERE circle_id=$1", [base.split("/c/")[1]])).rowCount; expect(await phones()).toBe(1);
  await p.evaluate((u) => (window as unknown as { fire: (e: string, d: unknown) => void }).fire("pushNotificationActionPerformed", { notification: { data: { url: u } } }), new URL(base).pathname + "/meds"); await expect(p).toHaveURL(/\/meds$/);
  await p.evaluate(() => (window as unknown as { fire: (e: string, d: unknown) => void }).fire("appUrlOpen", { url: "https://evil.example/join/x" })); await p.waitForTimeout(300); await expect(p).toHaveURL(/\/meds$/);
  await nav(p, "Family"); await p.getByRole("button", { name: "Log out" }).click(); await expect(p).toHaveURL(/login/); expect(await phones()).toBe(0);
});

test("privacy, terms, help and Apple's link file", async ({ request, page }) => {
  for (const x of ["privacy", "terms", "support"]) { await page.goto(`/${x}`); await expect(page.getByRole("link", { name: "help@example.com" }).first()).toBeVisible(); }
  const r = await request.get("/.well-known/apple-app-site-association"); expect(r.headers()["content-type"]).toContain("application/json");
  expect((await r.json()).applinks.details[0].appIDs).toEqual(["TEAM123456.com.example.test"]);
  await page.goto("/signup"); await expect(page.getByText("Abusive content isn’t allowed")).toBeVisible();
});

test("stats page: private, counts visitors once, and skips robots and the owner", async ({ browser }) => {
  const visit = async (addr: string, ua = "Mozilla/5.0 (iPhone) Safari/600") => { const c = await browser.newContext({ userAgent: ua, extraHTTPHeaders: { "x-forwarded-for": addr } }); const p = await c.newPage(); await p.goto("/"); return p; };
  const total = async () => (await db.query("SELECT count(*)::int n FROM front_views")).rows[0].n, before = await total();
  await visit("20.0.0.1"); await visit("20.0.0.1"); const owner = await visit("20.0.0.2"); await visit("20.0.0.3", "Mozilla/5.0 (compatible; Googlebot/2.1)");
  await expect.poll(total).toBe(before + 2);
  expect(JSON.stringify((await db.query("SELECT * FROM front_views")).rows)).not.toContain("20.0.0"); // no addresses kept
  const sam = await start(browser, "Sam");
  await sam.p.goto("/stats"); await expect(sam.p.getByLabel("Stats password")).toBeVisible(); await expect(sam.p.getByText("New sign-ups")).toHaveCount(0); // an ordinary account isn't enough
  await owner.goto("/stats"); await owner.getByLabel("Stats password").fill("wrong password 1"); await owner.getByRole("button", { name: "Open stats" }).click(); await expect(owner.getByText("isn’t right")).toBeVisible();
  await owner.getByLabel("Stats password").fill("stats-password-1"); await owner.getByRole("button", { name: "Open stats" }).click(); await expect(owner.getByRole("heading", { name: /on right now/ })).toContainText(/[1-9]/);
  await expect(owner.getByRole("row")).toHaveCount(8); await owner.goto("/"); await owner.waitForTimeout(400); expect(await total()).toBe(before + 2);
  const guess = await visit("20.0.0.9", "HeadlessChrome"); await guess.goto("/stats");
  for (let i = 0; i < 9; i++) { await guess.getByLabel("Stats password").fill("guess " + i); await guess.getByRole("button", { name: "Open stats" }).click(); await expect(guess.getByRole("button", { name: "Open stats" })).toBeEnabled(); }
  await expect(guess.getByText("Too many tries")).toBeVisible();
});
