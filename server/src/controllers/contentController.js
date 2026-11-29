const prisma = require("../lib/prisma");

const PAGE_KEYS = ["about-us", "privacy-policy", "terms-of-service"];
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const LIMITS = { heading: 200, body: 20000, sections: 100, title: 100, description: 300, glyph: 8, question: 300, answer: 5000 };

const toDateString = (d) => (d ? d.toISOString().slice(0, 10) : null);

function pageNotFound(res) {
  return res.status(404).json({ error: "Page not found." });
}

// Required trimmed text within a length limit. Returns { value } or { error }.
function requiredText(label, value, max) {
  if (typeof value !== "string" || !value.trim()) return { error: `${label} is required.` };
  if (value.trim().length > max) return { error: `${label} can be at most ${max} characters.` };
  return { value: value.trim() };
}
function optionalText(label, value, max) {
  if (value === undefined || value === null) return { value: null };
  if (typeof value !== "string") return { error: `${label} must be text.` };
  if (value.trim().length > max) return { error: `${label} can be at most ${max} characters.` };
  return { value: value.trim() || null };
}

// ---- About Us / Privacy Policy / Terms of Service ----

async function loadPage(pageKey) {
  const page = await prisma.contentPage.findUnique({
    where: { pageKey },
    include: { sections: { orderBy: [{ order: "asc" }, { id: "asc" }] } },
  });
  return {
    pageKey,
    lastUpdated: toDateString(page?.lastUpdated),
    sections: (page?.sections || []).map(({ id, heading, body, order }) => ({ id, heading, body, order })),
  };
}

// GET /api/content/:pageKey (public)
async function getContentPage(req, res) {
  try {
    if (!PAGE_KEYS.includes(req.params.pageKey)) return pageNotFound(res);
    res.json(await loadPage(req.params.pageKey));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not load this page." });
  }
}

// PUT /api/admin/content/:pageKey { lastUpdated, sections } — replaces the
// whole section list in one transaction (the editor's "Publish changes").
async function updateContentPage(req, res) {
  try {
    const { pageKey } = req.params;
    if (!PAGE_KEYS.includes(pageKey)) return pageNotFound(res);
    const { lastUpdated, sections } = req.body || {};
    if (typeof lastUpdated !== "string" || !DATE_PATTERN.test(lastUpdated) || Number.isNaN(new Date(`${lastUpdated}T00:00:00Z`).getTime())) {
      return res.status(400).json({ error: "lastUpdated must be a date (YYYY-MM-DD)." });
    }
    if (!Array.isArray(sections)) return res.status(400).json({ error: "sections must be a list." });
    if (sections.length > LIMITS.sections) return res.status(400).json({ error: `A page can have at most ${LIMITS.sections} sections.` });
    const clean = [];
    for (const [i, s] of sections.entries()) {
      const heading = requiredText(`Section ${i + 1} heading`, s?.heading, LIMITS.heading);
      if (heading.error) return res.status(400).json({ error: heading.error });
      const body = requiredText(`Section ${i + 1} text`, s?.body, LIMITS.body);
      if (body.error) return res.status(400).json({ error: body.error });
      clean.push({ heading: heading.value, body: body.value, order: i });
    }

    const date = new Date(`${lastUpdated}T00:00:00Z`);
    await prisma.$transaction(async (tx) => {
      const page = await tx.contentPage.upsert({
        where: { pageKey },
        create: { pageKey, lastUpdated: date },
        update: { lastUpdated: date },
      });
      await tx.contentSection.deleteMany({ where: { pageId: page.id } });
      if (clean.length) await tx.contentSection.createMany({ data: clean.map((s) => ({ ...s, pageId: page.id })) });
    });
    res.json(await loadPage(pageKey));
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not publish this page." });
  }
}

// ---- Help Center ----

async function loadHelpCenter() {
  const categories = await prisma.helpCategory.findMany({
    orderBy: [{ order: "asc" }, { createdAt: "asc" }],
    include: { faqs: { orderBy: [{ order: "asc" }, { id: "asc" }] } },
  });
  return {
    categories: categories.map((c) => ({
      id: c.id,
      title: c.title,
      description: c.description,
      glyph: c.glyph,
      order: c.order,
      faqs: c.faqs.map(({ id, question, answer, order }) => ({ id, question, answer, order })),
    })),
  };
}

// Every Help Center change answers with the full, fresh Help Center, so the
// editor always shows exactly what's saved.
async function respondWithHelpCenter(res, status = 200) {
  res.status(status).json(await loadHelpCenter());
}

function categoryInput(body, { partial }) {
  const data = {};
  if (!partial || body.title !== undefined) {
    const t = requiredText("Title", body.title, LIMITS.title);
    if (t.error) return { error: t.error };
    data.title = t.value;
  }
  for (const [field, label] of [["description", "Description"], ["glyph", "Icon"]]) {
    if (partial && body[field] === undefined) continue;
    const v = optionalText(label, body[field], LIMITS[field]);
    if (v.error) return { error: v.error };
    data[field] = v.value;
  }
  return { data };
}

function faqInput(body, { partial }) {
  const data = {};
  for (const [field, label] of [["question", "Question"], ["answer", "Answer"]]) {
    if (partial && body[field] === undefined) continue;
    const v = requiredText(label, body[field], LIMITS[field]);
    if (v.error) return { error: v.error };
    data[field] = v.value;
  }
  return { data };
}

// Swaps an item with its neighbour above or below. `siblings` is the ordered list.
async function swapWithNeighbour(siblings, id, direction, model) {
  const i = siblings.findIndex((x) => x.id === id);
  const j = direction === "up" ? i - 1 : i + 1;
  if (j < 0 || j >= siblings.length) return false;
  // Re-number the whole list in its new order (also repairs any gaps or ties).
  const next = [...siblings];
  [next[i], next[j]] = [next[j], next[i]];
  await prisma.$transaction(next.map((x, order) => prisma[model].update({ where: { id: x.id }, data: { order } })));
  return true;
}

// GET /api/content/help-center (public)
async function getHelpCenter(req, res) {
  try {
    await respondWithHelpCenter(res);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not load the Help Center." });
  }
}

// POST /api/admin/content/help-center/categories { title, description?, glyph? }
async function createCategory(req, res) {
  try {
    const { data, error } = categoryInput(req.body || {}, { partial: false });
    if (error) return res.status(400).json({ error });
    const last = await prisma.helpCategory.aggregate({ _max: { order: true } });
    await prisma.helpCategory.create({ data: { ...data, order: (last._max.order ?? -1) + 1 } });
    await respondWithHelpCenter(res, 201);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not add the category." });
  }
}

// PUT /api/admin/content/help-center/categories/:id
async function updateCategory(req, res) {
  try {
    const { data, error } = categoryInput(req.body || {}, { partial: true });
    if (error) return res.status(400).json({ error });
    if (Object.keys(data).length === 0) return res.status(400).json({ error: "Nothing to update." });
    const updated = await prisma.helpCategory.updateMany({ where: { id: req.params.id }, data });
    if (updated.count === 0) return res.status(404).json({ error: "Category not found." });
    await respondWithHelpCenter(res);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not update the category." });
  }
}

// DELETE /api/admin/content/help-center/categories/:id — its FAQs go with it.
async function deleteCategory(req, res) {
  try {
    const [, deleted] = await prisma.$transaction([
      prisma.helpFaq.deleteMany({ where: { categoryId: req.params.id } }),
      prisma.helpCategory.deleteMany({ where: { id: req.params.id } }),
    ]);
    if (deleted.count === 0) return res.status(404).json({ error: "Category not found." });
    await respondWithHelpCenter(res);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not delete the category." });
  }
}

// PUT /api/admin/content/help-center/categories/:id/move { direction: "up" | "down" }
async function moveCategory(req, res) {
  try {
    const { direction } = req.body || {};
    if (!["up", "down"].includes(direction)) return res.status(400).json({ error: 'direction must be "up" or "down".' });
    const siblings = await prisma.helpCategory.findMany({ orderBy: [{ order: "asc" }, { createdAt: "asc" }], select: { id: true } });
    if (!siblings.some((c) => c.id === req.params.id)) return res.status(404).json({ error: "Category not found." });
    if (!(await swapWithNeighbour(siblings, req.params.id, direction, "helpCategory"))) {
      return res.status(400).json({ error: `This category is already ${direction === "up" ? "first" : "last"}.` });
    }
    await respondWithHelpCenter(res);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not move the category." });
  }
}

// POST /api/admin/content/help-center/categories/:categoryId/faqs { question, answer }
async function createFaq(req, res) {
  try {
    const category = await prisma.helpCategory.findUnique({ where: { id: req.params.categoryId }, select: { id: true } });
    if (!category) return res.status(404).json({ error: "Category not found." });
    const { data, error } = faqInput(req.body || {}, { partial: false });
    if (error) return res.status(400).json({ error });
    const last = await prisma.helpFaq.aggregate({ where: { categoryId: category.id }, _max: { order: true } });
    await prisma.helpFaq.create({ data: { ...data, categoryId: category.id, order: (last._max.order ?? -1) + 1 } });
    await respondWithHelpCenter(res, 201);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not add the question." });
  }
}

// PUT /api/admin/content/help-center/faqs/:id { question?, answer? }
async function updateFaq(req, res) {
  try {
    const { data, error } = faqInput(req.body || {}, { partial: true });
    if (error) return res.status(400).json({ error });
    if (Object.keys(data).length === 0) return res.status(400).json({ error: "Nothing to update." });
    const updated = await prisma.helpFaq.updateMany({ where: { id: req.params.id }, data });
    if (updated.count === 0) return res.status(404).json({ error: "Question not found." });
    await respondWithHelpCenter(res);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not update the question." });
  }
}

// DELETE /api/admin/content/help-center/faqs/:id
async function deleteFaq(req, res) {
  try {
    const deleted = await prisma.helpFaq.deleteMany({ where: { id: req.params.id } });
    if (deleted.count === 0) return res.status(404).json({ error: "Question not found." });
    await respondWithHelpCenter(res);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not delete the question." });
  }
}

// PUT /api/admin/content/help-center/faqs/:id/move { direction } — within its category.
async function moveFaq(req, res) {
  try {
    const { direction } = req.body || {};
    if (!["up", "down"].includes(direction)) return res.status(400).json({ error: 'direction must be "up" or "down".' });
    const faq = await prisma.helpFaq.findUnique({ where: { id: req.params.id }, select: { categoryId: true } });
    if (!faq) return res.status(404).json({ error: "Question not found." });
    const siblings = await prisma.helpFaq.findMany({ where: { categoryId: faq.categoryId }, orderBy: [{ order: "asc" }, { id: "asc" }], select: { id: true } });
    if (!(await swapWithNeighbour(siblings, req.params.id, direction, "helpFaq"))) {
      return res.status(400).json({ error: `This question is already ${direction === "up" ? "first" : "last"}.` });
    }
    await respondWithHelpCenter(res);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: "Could not move the question." });
  }
}

module.exports = {
  getContentPage,
  updateContentPage,
  getHelpCenter,
  createCategory,
  updateCategory,
  deleteCategory,
  moveCategory,
  createFaq,
  updateFaq,
  deleteFaq,
  moveFaq,
};
