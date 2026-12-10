// Profile pictures and contact details (phone, LinkedIn, GitHub).
// API: uploading a picture (JPG, PNG and WebP accepted, checked by the file's first bytes;
// other types, disguised files, over 2 MB and no file refused), replacing it (the old file
// is deleted), removing it, the picture being served from /uploads and returned by sign-in,
// /api/auth/me and the recruiter and admin lists; contact details for candidates and
// recruiters (saving, link validation, clearing) and refused for admins.
// Browser: the candidate, recruiter and admin profile pages (upload, the header updating at
// once, surviving a reload, the in-page type check, removing; the About Me and recruiter
// information forms; the admin page having no contact fields), and other people's pictures
// on the recruiter's candidate view and the admin Users page.
// Restores the test accounts (pictures, contact details, About Me, recruiter information)
// and deletes the picture files it uploaded.
// usage (backend + frontend running, local database): node tests/e2e/profile-photo-contact.test.js
const { spawn } = require("child_process");
const fs = require("fs");
const path = require("path");
const zlib = require("zlib");
const { SERVER_DIR, API, APP, CHROME, OUT } = require("./env");
const prisma = require(path.join(SERVER_DIR, "src/lib/prisma"));
const { AVATAR_DIR } = require(path.join(SERVER_DIR, "src/lib/uploads"));
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = [];
const check = (n, ok, d = "") => { results.push(!!ok); console.log(`${ok ? "PASS" : "FAIL"} ${n}${d !== "" ? " — " + d : ""}`); };
const ORIGIN = API.replace(/\/api$/, "");
const EMAILS = { candidate: "candidate@test.com", recruiter: "recruiter@test.com", admin: "admin@test.com" };
const USER_FIELDS = { id: true, email: true, name: true, theme: true, avatarUrl: true, phone: true, linkedinUrl: true, githubUrl: true };
const ADMIN_MSG = "Admin accounts don't have a phone number or social links.";
const TYPE_MSG = "The profile picture must be a JPG, PNG or WebP image.";
const SIZE_MSG = "The profile picture must be 2 MB or smaller.";

// A w x h PNG; px(x, y) gives each pixel's [r, g, b].
function encodePng(w, h, px) {
  const table = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  const crc = (buf) => { let c = 0xffffffff; for (const b of buf) c = table[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
  const chunk = (type, data) => { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type), data]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([len, td, c]); };
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2;
  const raw = Buffer.alloc(h * (w * 3 + 1));
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const o = y * (w * 3 + 1) + 1 + x * 3; const [r, g, b] = px(x, y); raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; }
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk("IHDR", ihdr), chunk("IDAT", zlib.deflateSync(raw)), chunk("IEND", Buffer.alloc(0))]);
}
// A size x size PNG with a diagonal gradient.
const makePng = (size, [r0, g0, b0], [r1, g1, b1]) => encodePng(size, size, (x, y) => { const t = (x + y) / (2 * size - 2); return [r0 + (r1 - r0) * t, g0 + (g1 - g0) * t, b0 + (b1 - b0) * t]; });
// A wide (2:1) PNG: red left half, blue right half. A square crop of the middle is
// half and half; zoomed in and dragged fully right it's all red.
const RED = [220, 30, 30], BLUE = [30, 60, 220];
const makeWide = () => encodePng(400, 200, (x) => (x < 200 ? RED : BLUE));
// Just the leading bytes the server checks, padded: enough for a JPG / WebP signature test.
const JPG = Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), Buffer.alloc(200)]);
const WEBP = (() => { const b = Buffer.alloc(200); b.write("RIFF", 0, "ascii"); b.writeUInt32LE(192, 4); b.write("WEBPVP8 ", 8, "ascii"); return b; })();

async function apiLogin(email) {
  const r = await fetch(`${API}/auth/login`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ email, password: "test1234" }) });
  const j = await r.json(); if (!j.token) throw new Error(`login ${email}: ${JSON.stringify(j)}`); return j;
}
async function call(token, method, url, body) {
  const headers = token ? { Authorization: `Bearer ${token}` } : {};
  if (body) headers["Content-Type"] = "application/json";
  const r = await fetch(API + url, { method, headers, body: body ? JSON.stringify(body) : undefined });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j };
}
async function upload(token, buf, name = "me.png", type = "image/png", field = "avatar") {
  const fd = new FormData(); if (buf) fd.append(field, new Blob([buf], { type }), name);
  const r = await fetch(`${API}/users/me/avatar`, { method: "POST", headers: token ? { Authorization: `Bearer ${token}` } : {}, body: fd });
  const t = await r.text(); let j; try { j = JSON.parse(t); } catch { j = t; } return { s: r.status, j };
}
const fileOf = (url) => (url ? path.join(AVATAR_DIR, path.basename(url)) : null);

const chromes = [];
async function browser(port, profile) {
  chromes.push(spawn(CHROME, ["--headless=new", `--remote-debugging-port=${port}`, `--user-data-dir=${path.join(OUT, profile)}`, "--window-size=1400,1000", "--no-first-run", "about:blank"], { stdio: "ignore" }));
  let t; for (let i = 0; i < 40 && !t; i++) { try { t = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((x) => x.type === "page"); } catch {} if (!t) await sleep(250); }
  const ws = new WebSocket(t.webSocketDebuggerUrl); await new Promise((r) => ws.addEventListener("open", r));
  let id = 0; const pend = new Map(); const errs = [];
  const send = (m, p = {}) => new Promise((r, j) => { const i = ++id; const to = setTimeout(() => { pend.delete(i); j(new Error(`${m} timed out`)); }, 30000); pend.set(i, (v) => { clearTimeout(to); r(v); }); ws.send(JSON.stringify({ id: i, method: m, params: p })); });
  ws.addEventListener("message", (e) => { const m = JSON.parse(e.data); if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
    if (m.method === "Runtime.exceptionThrown") errs.push(m.params.exceptionDetails.exception?.description?.split("\n")[0]); });
  await send("Page.enable"); await send("Runtime.enable"); await send("DOM.enable");
  const ev = async (x) => (await send("Runtime.evaluate", { expression: x, returnByValue: true, awaitPromise: true })).result?.result?.value;
  const b = {
    errs, ev, send,
    go: async (u) => { await send("Page.navigate", { url: APP + u }); await sleep(1500); },
    reload: async () => { await send("Page.reload"); await sleep(1800); },
    waitFor: async (expr, ms = 8000) => { for (let i = 0; i < ms / 200; i++) { const v = await ev(expr); if (v) return v; await sleep(200); } return null; },
    setVal: (sel, v) => ev(`(() => { const el=document.querySelector(${JSON.stringify(sel)}); if(!el) return false; const proto = el.tagName==='TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto,'value').set.call(el, ${JSON.stringify(v)}); el.dispatchEvent(new Event('input',{bubbles:true})); return true; })()`),
    clickText: (txt, scope = "document") => ev(`(() => { const b=[...${scope}.querySelectorAll('button,a')].find(x=>x.textContent.trim()===${JSON.stringify(txt)}); if(!b) return false; b.click(); return true; })()`),
    // Puts a file into an <input type=file>, as if chosen in the file picker.
    chooseFile: async (selector, filePath) => {
      const doc = await send("DOM.getDocument", { depth: 0 });
      const q = await send("DOM.querySelector", { nodeId: doc.result.root.nodeId, selector });
      if (!q.result?.nodeId) return false;
      await send("DOM.setFileInputFiles", { nodeId: q.result.nodeId, files: [filePath] });
      return true;
    },
    // The src of a loaded picture inside `scope` (null if it shows initials or hasn't loaded).
    picture: (scope) => ev(`(() => { const i=document.querySelector(${JSON.stringify(scope + " [data-testid=avatar-image]")}); return i && i.complete && i.naturalWidth > 0 ? i.getAttribute('src') : null; })()`),
    shot: async (name) => fs.writeFileSync(path.join(OUT, name), Buffer.from((await send("Page.captureScreenshot", { format: "jpeg", quality: 75 })).result.data, "base64")),
  };
  b.login = async (email, landing) => {
    await b.go("/login"); await b.ev(`localStorage.clear(); sessionStorage.clear(); true`);
    await b.go("/login"); await b.waitFor(`!!document.getElementById('email')`);
    await b.setVal("#email", email); await b.setVal("#password", "test1234"); await b.clickText("Log in");
    return b.waitFor(`location.pathname === ${JSON.stringify(landing)}`, 10000);
  };
  return b;
}

// Clicking the enlargeable picture inside `scope` opens it large in the lightbox, and
// Escape closes it (focus going back to the picture). all: also closing by clicking the
// backdrop, the picture and ✕ (otherwise just the backdrop). staysOpen: something that
// must still be on the page after each close (a dialog underneath).
async function lightboxFlow(B, label, scope, expected, { all = false, staysOpen = null } = {}) {
  const sel = JSON.stringify(`${scope} [data-testid=avatar-enlarge]`);
  const open = async () => {
    await B.ev(`(() => { const b=document.querySelector(${sel}); b.focus(); b.click(); return true; })()`); // a real click focuses the button too
    return B.waitFor(`(() => { const i=document.querySelector('[data-testid=lightbox] img'); return i && i.complete && i.naturalWidth > 0 ? { src: i.getAttribute('src'), w: Math.round(i.getBoundingClientRect().width), h: Math.round(i.getBoundingClientRect().height), focus: document.activeElement?.getAttribute('aria-label'), label: document.querySelector('[data-testid=lightbox]').getAttribute('aria-label') } : null; })()`, 4000);
  };
  const closedOk = async () => !!(await B.waitFor(`!document.querySelector('[data-testid=lightbox]')`, 3000)) && (!staysOpen || (await B.ev(`!!document.querySelector(${JSON.stringify(staysOpen)})`)));
  const ready = await B.waitFor(`(() => { const b=document.querySelector(${sel}); return !!b && !b.disabled && b.querySelector('[data-testid=avatar-image]')?.getAttribute('src') === ${JSON.stringify(expected)}; })()`, 6000);
  const lb = ready && (await open());
  check(`${label}: clicking the big picture opens it large, with focus on Close`, !!lb && lb.src === expected && lb.w >= 300 && lb.focus === "Close" && /^Profile picture/.test(lb.label), JSON.stringify(lb));
  await B.ev(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); true`);
  check(`${label}: Escape closes it${staysOpen ? " (the dialog underneath stays open)" : ""}, focus back on the picture`, (await closedOk()) && (await B.ev(`document.activeElement === document.querySelector(${sel})`)));
  const closers = all ? [["clicking the backdrop", `document.querySelector('[data-testid=lightbox]').click()`], ["clicking the picture", `document.querySelector('[data-testid=lightbox] img').click()`], ["the ✕ button", `document.querySelector('[data-testid=lightbox] button[aria-label=Close]').click()`]] : [["clicking the backdrop", `document.querySelector('[data-testid=lightbox]').click()`]];
  for (const [how, js] of closers) {
    await open(); await B.ev(`${js}; true`);
    check(`${label}: ${how} closes it${staysOpen ? " (the dialog underneath stays open)" : ""}`, await closedOk());
  }
}

// Checks one role's profile page picture control end to end. Returns the uploaded URL.
async function pictureFlow(B, who, page, pngPath, gifPath, detailed = false) {
  await B.go(page);
  await B.waitFor(`!!document.querySelector('[data-testid=profile-photo]')`, 8000);
  check(`${who}: no picture yet, initials and an "Add profile photo" button`, (await B.ev(`!!document.querySelector('[data-testid=profile-photo] [data-testid=avatar-initials]') && !!document.querySelector('button[aria-label="Add profile photo"]')`)) && !(await B.ev(`[...document.querySelectorAll('button')].some(b => b.textContent.trim() === 'Remove photo')`)));
  check(`${who}: initials can't be enlarged (not a button)`, !(await B.ev(`!!document.querySelector('[data-testid=avatar-enlarge]')`)));
  await B.chooseFile("[data-testid=profile-photo-input]", gifPath);
  const typeErr = await B.waitFor(`document.querySelector('[data-testid=profile-photo] [role=alert]')?.textContent`, 4000);
  check(`${who}: choosing a GIF shows "Choose a JPG, PNG or WebP image." and uploads nothing`, typeErr === "Choose a JPG, PNG or WebP image." && !(await prisma.user.findUnique({ where: { email: EMAILS[who] } })).avatarUrl, typeErr);
  check(`${who}: a refused file doesn't open the crop screen`, !(await B.ev(`!!document.querySelector('[data-testid=image-cropper]')`)));
  const openCropper = async () => {
    await B.chooseFile("[data-testid=profile-photo-input]", pngPath);
    return B.waitFor(`!!document.querySelector('[data-testid=image-cropper] img') && document.querySelector('[data-testid=image-cropper] img').naturalWidth > 0`, 6000);
  };
  const nothingUploaded = async () => !(await prisma.user.findUnique({ where: { email: EMAILS[who] } })).avatarUrl && !(await B.ev(`!!document.querySelector('[data-testid=profile-photo] [data-testid=avatar-image]')`));
  check(`${who}: picking a PNG opens the crop screen (square, with a zoom slider) and uploads nothing yet`, (await openCropper()) && (await B.waitFor(`(() => { const a=document.querySelector('[data-testid=image-cropper] [data-testid=cropper]'); const r=a && a.getBoundingClientRect(); return !!document.getElementById('image-cropper-zoom') && !!r && r.width > 50 && Math.abs(r.width - r.height) < 2; })()`, 4000)) && (await nothingUploaded()));
  await B.clickText("Cancel", `document.querySelector('[data-testid=image-cropper]')`);
  check(`${who}: Cancel closes it and uploads nothing`, (await B.waitFor(`!document.querySelector('[data-testid=image-cropper]')`, 3000)) && (await nothingUploaded()));
  if (detailed) {
    check(`${who}: the same file can be picked again after cancelling`, await openCropper());
    // Key presses and drags are fired in the page: in headless Chrome, real input
    // (Input.dispatch*) stops arriving after a page load that follows signing in.
    await B.ev(`document.activeElement.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); true`);
    check(`${who}: Escape closes it and uploads nothing`, (await B.waitFor(`!document.querySelector('[data-testid=image-cropper]')`, 3000)) && (await nothingUploaded()));
    await openCropper();
    await B.ev(`document.querySelector('[data-testid=image-cropper]').parentElement.click(); true`);
    check(`${who}: clicking outside closes it and uploads nothing`, (await B.waitFor(`!document.querySelector('[data-testid=image-cropper]')`, 3000)) && (await nothingUploaded()));
  }
  await openCropper();
  if (detailed) {
    // Zoom in with the slider, then drag the picture as far right as it goes: the
    // square should then hold only the red left edge.
    await B.setVal("#image-cropper-zoom", "2");
    check(`${who}: the zoom slider zooms the picture`, !!(await B.waitFor(`/scale\\(2\\)/.test(document.querySelector('[data-testid=image-cropper] img').style.transform)`, 3000)), await B.ev(`document.querySelector('[data-testid=image-cropper] img').style.transform`));
    const before = await B.ev(`document.querySelector('[data-testid=image-cropper] img').style.transform`);
    await B.ev(`(async () => {
      const box = document.querySelector('[data-testid=image-cropper] .reactEasyCrop_Container');
      const r = box.getBoundingClientRect(), x = r.x + r.width / 2, y = r.y + r.height / 2;
      const at = (type, dx, el) => el.dispatchEvent(new MouseEvent(type, { bubbles: true, cancelable: true, button: 0, buttons: type === 'mouseup' ? 0 : 1, clientX: x + dx, clientY: y }));
      at('mousedown', 0, box);
      for (let i = 1; i <= 10; i++) { at('mousemove', i * 40, document); await new Promise(requestAnimationFrame); }
      at('mouseup', 400, document);
      return true;
    })()`);
    await sleep(400);
    check(`${who}: dragging moves the picture`, (await B.ev(`document.querySelector('[data-testid=image-cropper] img').style.transform`)) !== before);
  }
  await B.clickText("Save", `document.querySelector('[data-testid=image-cropper]')`);
  const src = await B.waitFor(`(() => { const i=document.querySelector('[data-testid=profile-photo] [data-testid=avatar-image]'); return i && i.complete && i.naturalWidth > 0 ? i.getAttribute('src') : null; })()`, 8000);
  const stored = (await prisma.user.findUnique({ where: { email: EMAILS[who] } })).avatarUrl;
  check(`${who}: Save closes the crop screen, uploads it and shows it on the page`, !!src && !!stored && src.endsWith(stored) && !(await B.ev(`!!document.querySelector('[data-testid=image-cropper]')`)), `${src} / ${stored}`);
  // What was uploaded: a JPEG square, never the original wide PNG.
  const shape = await B.ev(`new Promise((res) => { const i=new Image(); i.crossOrigin='anonymous'; i.onload=() => { const c=document.createElement('canvas'); c.width=i.naturalWidth; c.height=i.naturalHeight; const x=c.getContext('2d'); x.drawImage(i,0,0); const at=(fx,fy)=>[...x.getImageData(Math.floor(fx*(c.width-1)),Math.floor(fy*(c.height-1)),1,1).data].slice(0,3); res({ w: c.width, h: c.height, spots: [at(0.05,0.5), at(0.5,0.5), at(0.95,0.5), at(0.5,0.05), at(0.5,0.95)] }); }; i.onerror=() => res(null); i.src=${JSON.stringify(src)}; })`);
  const near = (p, c) => p.every((v, k) => Math.abs(v - c[k]) < 40);
  check(`${who}: the upload is the cropped square as a JPEG`, /\.jpg$/.test(stored) && !!shape && shape.w === shape.h && shape.w <= 1024, `${stored} ${shape && shape.w + "x" + shape.h}`);
  if (detailed) check(`${who}: it holds just the chosen part (all red: zoomed in and dragged to the left edge)`, !!shape && shape.spots.every((p) => near(p, RED)), JSON.stringify(shape?.spots));
  else check(`${who}: the default crop is the middle square (red left, blue right)`, !!shape && near(shape.spots[0], RED) && near(shape.spots[2], BLUE), JSON.stringify(shape?.spots));
  check(`${who}: the error message is gone`, !(await B.ev(`!!document.querySelector('[data-testid=profile-photo] [role=alert]')`)));
  check(`${who}: the header picture changes at once (no reload)`, (await B.picture("header")) === src, await B.picture("header"));
  check(`${who}: the button now says "Change profile photo"`, await B.ev(`!!document.querySelector('button[aria-label="Change profile photo"]')`));
  await lightboxFlow(B, `${who}'s own picture`, "[data-testid=profile-photo]", src, { all: detailed });
  const headerImg = `document.querySelector('header [data-testid=avatar-image]')`;
  await B.ev(`${headerImg}.click(); true`); await sleep(400);
  check(`${who}: the small header picture isn't enlargeable (no button, no lightbox on click)`, !(await B.ev(`!!${headerImg}.closest('[data-testid=avatar-enlarge]') || !!document.querySelector('[data-testid=lightbox]')`)));
  await B.ev(`document.body.dispatchEvent(new MouseEvent('mousedown', { bubbles: true })); true`); // closes the header menu
  await B.shot(`profile-photo-${who}.jpg`);
  await B.reload(); await B.waitFor(`!!document.querySelector('[data-testid=profile-photo]')`, 8000);
  check(`${who}: still there after a reload (page and header)`, (await B.waitFor(`(() => { const i=document.querySelector('[data-testid=profile-photo] [data-testid=avatar-image]'); return i && i.complete && i.naturalWidth > 0; })()`, 6000)) && (await B.picture("header")) === src);
  return src;
}
async function removeFlow(B, who) {
  const before = (await prisma.user.findUnique({ where: { email: EMAILS[who] } })).avatarUrl;
  await B.clickText("Remove photo");
  const gone = await B.waitFor(`!document.querySelector('[data-testid=profile-photo] [data-testid=avatar-image]') && !!document.querySelector('[data-testid=profile-photo] [data-testid=avatar-initials]')`, 6000);
  const after = (await prisma.user.findUnique({ where: { email: EMAILS[who] } })).avatarUrl;
  check(`${who}: Remove photo goes back to initials, in the header too, and clears it`, !!gone && !(await B.picture("header")) && after === null && !fs.existsSync(fileOf(before)));
}

(async () => {
  for (let i = 0; i < 40; i++) { try { if ((await fetch(API + "/health")).ok && (await fetch(APP)).ok) break; } catch {} await sleep(500); }
  const users = await prisma.user.findMany({ where: { email: { in: Object.values(EMAILS) } }, select: USER_FIELDS });
  const by = Object.fromEntries(users.map((u) => [Object.keys(EMAILS).find((k) => EMAILS[k] === u.email), u]));
  const candProfile = await prisma.candidateProfile.findUnique({ where: { userId: by.candidate.id } });
  const recProfile = await prisma.recruiterProfile.findUnique({ where: { userId: by.recruiter.id } });
  const filesBefore = new Set(fs.readdirSync(AVATAR_DIR));
  const png = path.join(OUT, "profile-photo.png"); fs.writeFileSync(png, makeWide());
  const gif = path.join(OUT, "profile-photo.gif"); fs.writeFileSync(gif, Buffer.from("GIF89a" + "\0".repeat(40), "binary"));
  try {
    // Start every account without a picture or contact details.
    await prisma.user.updateMany({ where: { email: { in: Object.values(EMAILS) } }, data: { avatarUrl: null, phone: null, linkedinUrl: null, githubUrl: null, theme: "light" } });
    const ct = (await apiLogin(EMAILS.candidate)).token, rt = (await apiLogin(EMAILS.recruiter)).token, at = (await apiLogin(EMAILS.admin)).token;

    console.log("\n=== Picture API");
    check("upload without signing in: 401", (await upload(null, makePng(8, [0, 0, 0], [9, 9, 9]))).s === 401);
    let r = await upload(ct, null);
    check("no file: 400 'Choose an image to upload'", r.s === 400 && /Choose an image to upload/.test(r.j.error), r.j.error);
    r = await upload(ct, makePng(8, [0, 0, 0], [9, 9, 9]), "me.png", "image/png", "photo");
    check("file in the wrong form field: 400", r.s === 400 && /"avatar" form field/.test(r.j.error), r.j.error);
    r = await upload(ct, Buffer.from("GIF89a" + "\0".repeat(40), "binary"), "me.gif", "image/gif");
    check("GIF: 400 with the type message", r.s === 400 && r.j.error === TYPE_MSG, r.j.error);
    r = await upload(ct, Buffer.from("<svg xmlns='http://www.w3.org/2000/svg'/>"), "me.png", "image/png");
    check("text named .png (disguised): 400 with the type message", r.s === 400 && r.j.error === TYPE_MSG, r.j.error);
    r = await upload(ct, makePng(8, [0, 0, 0], [9, 9, 9]), "me.jpg", "image/jpeg");
    check("a PNG named .jpg: 400 (the bytes must match the name)", r.s === 400 && r.j.error === TYPE_MSG, r.j.error);
    r = await upload(ct, Buffer.concat([makePng(8, [0, 0, 0], [9, 9, 9]), Buffer.alloc(2 * 1024 * 1024)]));
    check("over 2 MB: 400 with the size message", r.s === 400 && r.j.error === SIZE_MSG, r.j.error);
    check("nothing was saved by the refused uploads", !(await prisma.user.findUnique({ where: { id: by.candidate.id } })).avatarUrl && fs.readdirSync(AVATAR_DIR).length === filesBefore.size);

    for (const [buf, name, type, ext] of [[JPG, "me.jpg", "image/jpeg", "jpg"], [JPG, "me.jpeg", "image/jpeg", "jpeg"], [WEBP, "me.webp", "image/webp", "webp"]]) {
      r = await upload(ct, buf, name, type);
      check(`${name}: 200, saved as .${ext}`, r.s === 200 && new RegExp(`^/uploads/avatars/${by.candidate.id}-\\d+\\.${ext}$`).test(r.j.avatarUrl), r.j.avatarUrl);
    }
    const prev = r.j.avatarUrl;
    r = await upload(ct, makePng(64, [0, 0, 255], [255, 0, 0]));
    const first = r.j.avatarUrl;
    check("PNG: 200, returns the settings with the new avatarUrl", r.s === 200 && /\.png$/.test(first) && r.j.email === EMAILS.candidate, first);
    check("replacing deletes the previous file and keeps only the new one", !fs.existsSync(fileOf(prev)) && fs.existsSync(fileOf(first)) && fs.readdirSync(AVATAR_DIR).filter((f) => !filesBefore.has(f)).length === 1);
    const img = await fetch(ORIGIN + first);
    check("served from /uploads as image/png", img.status === 200 && img.headers.get("content-type") === "image/png", `${img.status} ${img.headers.get("content-type")}`);
    check("GET /api/auth/me returns it", (await call(ct, "GET", "/auth/me")).j.avatarUrl === first);
    check("signing in returns it", (await apiLogin(EMAILS.candidate)).user.avatarUrl === first);
    check("GET /api/users/me/settings returns it", (await call(ct, "GET", "/users/me/settings")).j.avatarUrl === first);
    r = await call(ct, "PUT", "/users/me/settings", { avatarUrl: "/uploads/avatars/someone-else.png" });
    check("avatarUrl can't be set through settings", r.s === 400 && (await prisma.user.findUnique({ where: { id: by.candidate.id } })).avatarUrl === first, r.s);

    console.log("\n=== Other people's pictures");
    const search = await call(rt, "GET", "/recruiter/candidates");
    const hit = (Array.isArray(search.j) ? search.j : search.j.candidates || []).find((c) => c.user?.id === by.candidate.id);
    check("recruiter's candidate search includes the candidate's picture", hit?.user?.avatarUrl === first, JSON.stringify(hit?.user));
    check("recruiter's candidate profile includes it", (await call(rt, "GET", `/recruiter/candidates/${by.candidate.id}`)).j.user?.avatarUrl === first);
    const list = await call(at, "GET", "/admin/users");
    const row = (Array.isArray(list.j) ? list.j : list.j.users || []).find((u) => u.id === by.candidate.id);
    check("admin's user list includes it", row?.avatarUrl === first, JSON.stringify(row?.avatarUrl));

    r = await call(ct, "DELETE", "/users/me/avatar");
    check("DELETE: 200, avatarUrl null, file deleted", r.s === 200 && r.j.avatarUrl === null && !fs.existsSync(fileOf(first)));
    check("DELETE again (no picture): still 200", (await call(ct, "DELETE", "/users/me/avatar")).s === 200);
    check("DELETE without signing in: 401", (await call(null, "DELETE", "/users/me/avatar")).s === 401);

    console.log("\n=== Contact details API");
    for (const [who, t] of [["candidate", ct], ["recruiter", rt]]) {
      r = await call(t, "PUT", "/users/me/settings", { phone: "  +94 77 123 4567 ", linkedinUrl: "https://www.linkedin.com/in/zz", githubUrl: "https://github.com/zz" });
      check(`${who}: saves phone (trimmed), LinkedIn and GitHub`, r.s === 200 && r.j.phone === "+94 77 123 4567" && r.j.linkedinUrl === "https://www.linkedin.com/in/zz" && r.j.githubUrl === "https://github.com/zz", JSON.stringify([r.j.phone, r.j.linkedinUrl, r.j.githubUrl]));
      r = await call(t, "PUT", "/users/me/settings", { linkedinUrl: "HTTPS://LinkedIn.com/in/zz2" });
      check(`${who}: https://linkedin.com/ (any case) accepted`, r.s === 200 && r.j.linkedinUrl === "HTTPS://LinkedIn.com/in/zz2");
      for (const [body, re] of [[{ linkedinUrl: "https://example.com/in/zz" }, /linkedinUrl must be a LinkedIn link/], [{ linkedinUrl: "http://www.linkedin.com/in/zz" }, /linkedinUrl must be a LinkedIn link/], [{ githubUrl: "https://gitlab.com/zz" }, /githubUrl must be a GitHub link/], [{ githubUrl: 5 }, /githubUrl must be a GitHub link/], [{ phone: 123 }, /phone must be text/]]) {
        r = await call(t, "PUT", "/users/me/settings", body);
        check(`${who}: ${JSON.stringify(body)} refused with a clear 400`, r.s === 400 && re.test(r.j.error), r.j.error);
      }
      r = await call(t, "PUT", "/users/me/settings", { theme: "dark", githubUrl: "https://gitlab.com/zz" });
      check(`${who}: a request with one bad link saves nothing`, r.s === 400 && (await prisma.user.findUnique({ where: { email: EMAILS[who] } })).theme !== "dark");
      r = await call(t, "PUT", "/users/me/settings", { phone: "", linkedinUrl: null, githubUrl: "   " });
      check(`${who}: "" / null / spaces clear them`, r.s === 200 && r.j.phone === null && r.j.linkedinUrl === null && r.j.githubUrl === null);
    }
    r = await call(rt, "PUT", "/recruiter/me/profile", { phone: "+1 555 0100", jobTitle: "Talent Lead" });
    check("recruiter profile API no longer takes phone", r.s === 200 && (await prisma.user.findUnique({ where: { id: by.recruiter.id } })).phone === null && !("phone" in (await call(rt, "GET", "/recruiter/me/profile")).j), r.s);
    for (const body of [{ phone: "+94 11 222 3333" }, { linkedinUrl: "https://www.linkedin.com/in/x" }, { githubUrl: "https://github.com/x" }, { phone: null }, { githubUrl: "" }]) {
      r = await call(at, "PUT", "/users/me/settings", body);
      check(`admin: ${JSON.stringify(body)} refused ("${ADMIN_MSG}")`, r.s === 400 && r.j.error === ADMIN_MSG, `${r.s} ${r.j.error}`);
    }
    const adminTheme = (await prisma.user.findUnique({ where: { id: by.admin.id }, select: { theme: true } })).theme;
    r = await call(at, "PUT", "/users/me/settings", { theme: adminTheme === "dark" ? "light" : "dark", phone: "1" });
    check("admin: theme plus phone refused as a whole (theme not saved)", r.s === 400 && (await prisma.user.findUnique({ where: { id: by.admin.id } })).theme === adminTheme);
    check("admin: can still upload a picture", (await upload(at, makePng(8, [0, 0, 0], [9, 9, 9]))).s === 200 && (await call(at, "DELETE", "/users/me/avatar")).s === 200);

    console.log("\n=== Candidate profile page");
    const C = await browser(9541, "chrome-photo-candidate");
    check("candidate signed in", await C.login(EMAILS.candidate, "/candidate/dashboard"));
    const candSrc = await pictureFlow(C, "candidate", "/candidate/profile", png, gif, true);
    await C.go("/candidate/dashboard");
    check("candidate: the picture shows on another page (dashboard header)", (await C.waitFor(`(() => { const i=document.querySelector('header [data-testid=avatar-image]'); return i && i.complete && i.naturalWidth > 0 ? i.getAttribute('src') : null; })()`, 6000)) === candSrc);
    await C.go("/candidate/profile"); await C.waitFor(`!!document.querySelector('[data-testid=profile-photo]')`, 8000);
    const bioBefore = (await prisma.candidateProfile.findUnique({ where: { userId: by.candidate.id } })).bio;
    await C.ev(`(() => { const h=[...document.querySelectorAll('h3')].find(x => x.textContent.trim()==='About Me'); h.parentElement.querySelector('button').click(); return true; })()`);
    await C.waitFor(`!!document.getElementById('about-linkedinUrl')`);
    await C.setVal("#about-bio", "zz bio that must not be saved");
    await C.setVal("#about-linkedinUrl", "https://example.com/zz");
    await C.clickText("Save changes");
    const aboutErr = await C.waitFor(`document.querySelector('[role=alert]')?.textContent`, 6000);
    check("About Me: a bad LinkedIn link shows the server's message and the modal stays open", /linkedinUrl must be a LinkedIn link/.test(aboutErr || "") && (await C.ev(`!!document.getElementById('about-linkedinUrl')`)), aboutErr);
    check("About Me: nothing saved (bio unchanged)", (await prisma.candidateProfile.findUnique({ where: { userId: by.candidate.id } })).bio === bioBefore);
    await C.setVal("#about-linkedinUrl", "https://www.linkedin.com/in/zz-candidate");
    await C.setVal("#about-githubUrl", "https://github.com/zz-candidate");
    await C.clickText("Save changes");
    await C.waitFor(`!document.getElementById('about-linkedinUrl')`, 6000);
    const cu = await prisma.user.findUnique({ where: { id: by.candidate.id } });
    check("About Me: LinkedIn and GitHub saved, with the bio", cu.linkedinUrl === "https://www.linkedin.com/in/zz-candidate" && cu.githubUrl === "https://github.com/zz-candidate" && (await prisma.candidateProfile.findUnique({ where: { userId: by.candidate.id } })).bio === "zz bio that must not be saved");
    const links = await C.ev(`[...document.querySelectorAll('[data-testid=profile-links] a')].map(a => a.textContent.trim() + '->' + a.getAttribute('href') + ' ' + a.target + ' ' + a.rel)`);
    check("About Me: shown as LinkedIn and GitHub links opening in a new tab", JSON.stringify(links) === JSON.stringify(["LinkedIn->https://www.linkedin.com/in/zz-candidate _blank noopener noreferrer", "GitHub->https://github.com/zz-candidate _blank noopener noreferrer"]), JSON.stringify(links));
    await C.reload(); await C.waitFor(`!!document.querySelector('[data-testid=profile-links]')`, 6000);
    check("About Me: links still there after a reload", (await C.ev(`document.querySelectorAll('[data-testid=profile-links] a').length`)) === 2);

    console.log("\n=== Recruiter profile page");
    const R = await browser(9542, "chrome-photo-recruiter");
    check("recruiter signed in", await R.login(EMAILS.recruiter, "/recruiter/dashboard"));
    await R.go(`/recruiter/candidates/${by.candidate.id}`);
    check("recruiter's view of the candidate shows the candidate's picture", (await R.waitFor(`(() => { const i=document.querySelector('main [data-testid=avatar-image]'); return i && i.complete && i.naturalWidth > 0 ? i.getAttribute('src') : null; })()`, 8000)) === candSrc);
    await lightboxFlow(R, "recruiter's view of a candidate", "main", candSrc);
    await R.go("/recruiter/find-candidates");
    await R.waitFor(`!!document.querySelector('input[placeholder^="Search by name"]')`, 8000);
    await R.setVal('input[placeholder^="Search by name"]', "Candidate Test");
    await R.ev(`document.querySelector('input[placeholder^="Search by name"]').form.requestSubmit(); true`);
    const best = await R.waitFor(`(() => { const h=[...document.querySelectorAll('main h2')].find(x => x.textContent.trim() === 'Candidate Test'); const b=h && h.closest('.p-8')?.querySelector('[data-testid=avatar-enlarge]'); return b ? document.querySelectorAll('main [data-testid=avatar-enlarge]').length : null; })()`, 8000);
    check("Find Candidates: the best match's big picture is the only enlargeable one", best === 1, best);
    await lightboxFlow(R, "Find Candidates best match", "main", candSrc);
    await pictureFlow(R, "recruiter", "/recruiter/profile", png, gif);
    await R.clickText("Edit information", `document.querySelector('section[aria-label="Recruiter information"]')`);
    await R.waitFor(`!!document.getElementById('edit-phone')`);
    await R.setVal("#edit-phone", "+94 77 555 0101");
    await R.setVal("#edit-githubUrl", "github.com/zz");
    await R.clickText("Save changes");
    const recErr = await R.waitFor(`document.querySelector('form [role=alert]')?.textContent`, 6000);
    check("recruiter information: a bad GitHub link shows the server's message, nothing saved", /githubUrl must be a GitHub link/.test(recErr || "") && (await prisma.user.findUnique({ where: { id: by.recruiter.id } })).phone === null, recErr);
    await R.setVal("#edit-githubUrl", "https://github.com/zz-recruiter");
    await R.setVal("#edit-linkedinUrl", "https://linkedin.com/in/zz-recruiter");
    await R.clickText("Save changes");
    await R.waitFor(`!document.getElementById('edit-phone')`, 6000);
    const ru = await prisma.user.findUnique({ where: { id: by.recruiter.id } });
    check("recruiter information: phone, LinkedIn and GitHub saved on the user", ru.phone === "+94 77 555 0101" && ru.linkedinUrl === "https://linkedin.com/in/zz-recruiter" && ru.githubUrl === "https://github.com/zz-recruiter", JSON.stringify([ru.phone, ru.linkedinUrl, ru.githubUrl]));
    await R.reload(); await R.waitFor(`!!document.querySelector('section[aria-label="Recruiter information"] [data-testid=profile-links]')`, 6000);
    const info = await R.ev(`document.querySelector('section[aria-label="Recruiter information"]').innerText`);
    check("recruiter information: phone and both links shown after a reload", info.includes("+94 77 555 0101") && (await R.ev(`document.querySelectorAll('section[aria-label="Recruiter information"] [data-testid=profile-links] a').length`)) === 2, JSON.stringify(info.replace(/\s+/g, " ").slice(0, 160)));
    await removeFlow(R, "recruiter");

    console.log("\n=== Admin profile page");
    const A = await browser(9543, "chrome-photo-admin");
    check("admin signed in", await A.login(EMAILS.admin, "/admin/dashboard"));
    await A.go("/admin/users");
    check("admin Users page shows the candidate's picture", !!(await A.waitFor(`[...document.querySelectorAll('main [data-testid=avatar-image]')].some(i => i.complete && i.naturalWidth > 0 && i.getAttribute('src') === ${JSON.stringify(candSrc)})`, 8000)));
    const thumb = `[...document.querySelectorAll('main table [data-testid=avatar-image]')].find(i => i.getAttribute('src') === ${JSON.stringify(candSrc)})`;
    await A.ev(`${thumb}.click(); true`); await sleep(400);
    check("admin Users list: thumbnails aren't enlargeable (no button, no lightbox on click)", !(await A.ev(`!!document.querySelector('main table [data-testid=avatar-enlarge]') || !!document.querySelector('[data-testid=lightbox]')`)));
    await A.ev(`${thumb}.closest('tr').querySelector('[data-row-menu]').click(); true`);
    await A.waitFor(`[...document.querySelectorAll('button')].some(b => b.textContent.trim() === 'View details')`, 3000);
    await A.clickText("View details");
    await lightboxFlow(A, "admin's user details", "body", candSrc, { staysOpen: "[data-testid=avatar-enlarge]" });
    await A.ev(`document.querySelector('[data-testid=avatar-enlarge]').closest('.fixed').click(); true`);
    check("admin's user details: closes as before", !!(await A.waitFor(`!document.querySelector('[data-testid=avatar-enlarge]')`, 3000)));
    await pictureFlow(A, "admin", "/admin/profile", png, gif);
    const card = await A.ev(`document.querySelector('section[aria-label=Profile]').innerText`);
    check("admin profile: no Phone or Links", !/\bPhone\b|\bLinks\b/.test(card) && !(await A.ev(`!!document.querySelector('[data-testid=profile-links]')`)));
    await A.clickText("Edit profile"); await A.waitFor(`!!document.getElementById('admin-name')`);
    check("admin Edit profile: only the name field", JSON.stringify(await A.ev(`[...document.querySelectorAll('form input')].map(i => i.id)`)) === JSON.stringify(["admin-name"]));
    await A.ev(`document.querySelector('[aria-label=Close], button[aria-label="Close"]')?.click(); true`);
    await A.reload(); await A.waitFor(`!!document.querySelector('[data-testid=profile-photo]')`, 8000);
    await removeFlow(A, "admin");

    // candidate removes last, after the others have seen the picture
    await C.go("/candidate/profile"); await C.waitFor(`!!document.querySelector('[data-testid=profile-photo] [data-testid=avatar-image]')`, 8000);
    await removeFlow(C, "candidate");
    await A.go("/admin/users");
    check("after removing, the admin Users page shows the candidate's initials again", !!(await A.waitFor(`![...document.querySelectorAll('main [data-testid=avatar-image]')].some(i => i.getAttribute('src') === ${JSON.stringify(candSrc)})`, 8000)));

    const errs = [...C.errs, ...R.errs, ...A.errs];
    check("no uncaught page errors", errs.length === 0, errs.join(" | "));
  } catch (e) { check("script error", false, e.stack); }
  finally {
    for (const u of users) { const { id, email, ...data } = u; await prisma.user.update({ where: { id }, data }); }
    if (candProfile) { const { id, userId, createdAt, updatedAt, ...data } = candProfile; await prisma.candidateProfile.update({ where: { userId }, data }); }
    if (recProfile) { const { id, userId, createdAt, updatedAt, ...data } = recProfile; await prisma.recruiterProfile.update({ where: { userId }, data }); }
    const kept = new Set(users.map((u) => u.avatarUrl && path.basename(u.avatarUrl)).filter(Boolean));
    let removed = 0;
    for (const f of fs.readdirSync(AVATAR_DIR)) if (!filesBefore.has(f) && !kept.has(f)) { fs.unlinkSync(path.join(AVATAR_DIR, f)); removed++; }
    console.log(`\nrestored the test accounts' pictures, contact details, About Me and recruiter information; deleted ${removed} uploaded file(s)`);
    chromes.forEach((c) => c.kill());
    await prisma.$disconnect();
    console.log(`${results.filter(Boolean).length}/${results.length} checks passed`);
    process.exit(results.length && results.every(Boolean) ? 0 : 1);
  }
})();
