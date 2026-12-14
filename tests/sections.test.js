/* Category sections: Dry Fruits last, admin add/remove (demo data layer). */
const assert = require("assert");
const store = new Map();
global.localStorage = {
  getItem: (k) => (store.has(k) ? store.get(k) : null),
  setItem: (k, v) => store.set(k, String(v)),
  removeItem: (k) => store.delete(k),
};
const core = require("../public/assets/core.js");
const BH = global.BH;
for (const k of ["sections","addSection","sectionName","sectionNote","cat_dryfruits",
                 "confirmDeleteSection","dryFruitsLast"]) {
  assert.ok(core.STR.en[k], "missing EN " + k);
  assert.ok(core.STR.bn[k], "missing BN " + k);
}
(async () => {
  let cats = await BH.DB.listCategories();
  assert.strictEqual(cats[cats.length - 1].id, "dryfruits", "Dry Fruits last by default");
  // even if stored order puts dryfruits first, sorting pins it last
  const shuffled = BH.sortSections(cats.map((c, i) => ({ ...c, sortOrder: c.id === "dryfruits" ? -99 : i })));
  assert.strictEqual(shuffled[shuffled.length - 1].id, "dryfruits", "Dry Fruits pinned last");
  // add a section -> appears before Dry Fruits
  await BH.DB.saveCategory({ name: "Vegetables", nameBn: "সবজি", visible: true });
  cats = await BH.DB.listCategories();
  assert.ok(cats.some((c) => c.id === "vegetables"), "new section added");
  assert.strictEqual(cats[cats.length - 1].id, "dryfruits", "Dry Fruits still last after add");
  // rename + hide
  await BH.DB.saveCategory({ id: "vegetables", name: "Fresh Vegetables", nameBn: "টাটকা সবজি", visible: false });
  cats = await BH.DB.listCategories();
  const veg = cats.find((c) => c.id === "vegetables");
  assert.strictEqual(veg.name, "Fresh Vegetables"); assert.strictEqual(veg.visible, false);
  // product in removed section moves to Other, not deleted
  const db = JSON.parse(store.get("bazarhub_db_v1"));
  db.products.push({ id: "px", storeId: "store-1", name: "Potato", price: 30, category: "vegetables", available: true });
  store.set("bazarhub_db_v1", JSON.stringify(db));
  await BH.DB.deleteCategory("vegetables");
  cats = await BH.DB.listCategories();
  assert.ok(!cats.some((c) => c.id === "vegetables"), "section removed");
  const prods = await BH.DB.listProducts();
  const px = prods.find((p) => p.id === "px");
  assert.ok(px, "product survived section removal");
  assert.strictEqual(px.category, "other", "product moved to Other");
  // reorder keeps Dry Fruits last
  const ids = cats.map((c) => c.id).reverse();
  const reordered = await BH.DB.reorderCategories(ids);
  assert.strictEqual(reordered[reordered.length - 1].id, "dryfruits", "Dry Fruits last after reorder");
  console.log("sections.test.js OK");
})().catch((e) => { console.error(e); process.exit(1); });
