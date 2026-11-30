<template>
  <div>
    <div class="drawer-back" @click="close()"></div>
    <aside class="drawer" role="dialog" :aria-label="title" v-esc="close">
      <div class="drawer-head"><h2>{{ title }}</h2><button type="button" class="icon-btn" @click="close()" aria-label="Close">×</button></div>
      <div class="drawer-body">
        <div class="if-top">
          <div class="if-pic-col">
            <label class="if-pic" :class="{ need: !f.photo }" :aria-label="f.photo ? 'Change the item photo' : 'Add an item photo'">
              <img v-if="f.photo" :src="f.photo" alt=""><span v-else>Add photo</span>
              <span class="if-pic-btn" v-if="f.photo">Change photo</span>
              <input type="file" accept="image/*" hidden @change="pickThumb">
            </label>
            <span class="if-req" v-if="!f.photo">Photo required</span>
          </div>
          <div class="if-main">
            <div class="field"><label for="if-name">Name</label><input id="if-name" class="input" v-model="f.name" maxlength="120" placeholder="e.g. Bath towel, white 70×140" @input="dirty = true"></div>
            <div class="if-2">
              <div class="field"><label for="if-code">Code (made by the system)</label>
                <div id="if-code" class="input if-code">{{ item?.code || (cat ? `${cat.prefix}-…  (given when saved)` : 'Given when saved') }}</div></div>
              <div class="field"><label for="if-cat">Category</label>
                <select id="if-cat" class="input" v-model="f.category" @change="onCat">
                  <option v-for="c in cats" :key="c.name" :value="c.name">{{ c.name }}</option>
                  <option value="__new">+ New category…</option>
                </select></div>
            </div>
            <div class="if-newcat" v-if="newCat.open">
              <input class="input" v-model="newCat.name" maxlength="40" placeholder="Category name, e.g. Kitchen" aria-label="New category name" @input="newCat.prefix = guessPrefix(newCat.name, cats.map(c => c.prefix))">
              <input class="input if-prefix" v-model="newCat.prefix" maxlength="4" placeholder="KIT" aria-label="Code prefix" @input="newCat.prefix = cleanPrefix(newCat.prefix)">
              <button type="button" class="btn" :disabled="busy" @click="makeCat()">Add</button>
              <button type="button" class="btn" @click="newCat.open = false; f.category = prevCat">Cancel</button>
              <span class="help if-wide">{{ `Codes in this category: ${newCat.prefix || 'XXX'}-0001, ${newCat.prefix || 'XXX'}-0002…` }}</span>
            </div>
          </div>
        </div>
        <div class="if-3">
          <div class="field"><label for="if-unit">Counted by the</label><input id="if-unit" class="input" v-model="f.unit" maxlength="20" placeholder="piece, set, box, pack" @input="dirty = true"></div>
          <div class="field"><label for="if-min">Low stock below</label><input id="if-min" class="input" type="number" min="0" inputmode="numeric" v-model.number="f.min" @input="dirty = true"></div>
          <div class="field"><label for="if-cost">Price we pay per unit, RM (optional)</label><input id="if-cost" class="input" type="number" min="0" step="0.01" inputmode="decimal" v-model="f.cost" placeholder="e.g. 18.50" @input="dirty = true"></div>
        </div>
        <p class="help if-price">A change here is added to the item's price history. Receive stock with a price paid updates it too.</p>
        <label class="if-check"><input type="checkbox" v-model="f.borrowable" @change="dirty = true"> Staff borrow it and bring it back (hair dryer, tools)</label>
        <p class="help" v-if="!item">The item starts at 0. Use Receive stock (or Bulk upload) to add what is on the shelf, so it is in the log.</p>
        <div class="notice warn" v-if="item && item.active === false">This item is switched off: it is hidden from requests. Switch it on to use it again.</div>
        <div class="notice warn" v-if="item && deletable === false">{{ `This item has stock history, so it can't be deleted. Switch off hides it from requests and keeps its log.` }}</div>
        <div class="notice warn" v-if="error">{{ error }}</div>
      </div>
      <div class="drawer-foot if-foot">
        <div class="if-left" v-if="item">
          <button type="button" class="btn if-del" :disabled="busy || !deletable" :title="deletable ? '' : 'Only an item that never had stock can be deleted'" @click="remove()">Delete item</button>
          <button type="button" class="btn" :disabled="busy" @click="toggleActive()">{{ item.active === false ? 'Switch on' : 'Switch off' }}</button>
        </div>
        <button type="button" class="btn" @click="close()">Cancel</button>
        <button type="button" class="btn btn-primary" :disabled="busy || newCat.open" @click="save()">{{ busy ? 'Saving…' : item ? 'Save item' : 'Add item' }}</button>
      </div>
    </aside>
  </div>
</template>

<script>
// Add or edit an inventory item (Inventory and the item page). The code is made by the system (lib/inventory.js takeCodes);
// a photo is required. Edit: switch off / on, and delete when the item never had stock. Emits saved, deleted, close, categories.
import { useSession } from '@/stores/session.js';
import { friendlyError } from '@/lib/finance-data.js';
import { askConfirm } from '@/lib/confirm.js';
import { toast } from '@/lib/toast.js';
import { saveItem, setItemActive, canDeleteItem, deleteItem, addCategory, thumbImage, guessPrefix, cleanPrefix } from '@/lib/inventory.js';

const me = useSession();
const msg = (e, what) => (e.code ? friendlyError(e, what) : e.message);

export default {
  props: { item: { type: Object, default: null }, categories: { type: Array, required: true }, items: { type: Array, default: () => [] } },
  emits: ['saved', 'deleted', 'close', 'categories'],
  data() {
    const it = this.item;
    return {
      cats: [...this.categories], busy: false, error: '', dirty: false, deletable: null, prevCat: '',
      newCat: { open: false, name: '', prefix: '' },
      f: it ? { name: it.name, category: it.category, unit: it.unit, min: it.min, cost: it.cost ?? '', borrowable: !!it.borrowable, active: it.active !== false, photo: it.photo || '' }
        : { name: '', category: this.categories[0]?.name || 'Other', unit: 'piece', min: 0, cost: '', borrowable: false, active: true, photo: '' }
    };
  },
  computed: {
    title() { return this.item ? `Edit ${this.item.name}` : 'Add item'; },
    cat() { return this.cats.find(c => c.name === this.f.category); }
  },
  async mounted() {
    this.prevCat = this.f.category;
    if (this.item) this.deletable = await canDeleteItem(this.item).catch(() => false);
  },
  methods: {
    guessPrefix, cleanPrefix,
    onCat() {
      if (this.f.category !== '__new') { this.prevCat = this.f.category; this.dirty = true; return; }
      this.newCat = { open: true, name: '', prefix: '' };
    },
    async makeCat() {
      this.error = ''; this.busy = true;
      try {
        const c = await addCategory(me, this.newCat.name, this.newCat.prefix);
        this.cats.push(c); this.f.category = c.name; this.newCat.open = false; this.dirty = true;
        this.$emit('categories'); toast(`Category ${c.name} added`);
      } catch (e) { this.error = msg(e, 'add the category'); }
      this.busy = false;
    },
    async pickThumb(e) {
      const file = e.target.files?.[0]; e.target.value = '';
      if (!file) return;
      try { this.f.photo = await thumbImage(file); this.dirty = true; } catch (err) { this.error = err.message; }
    },
    async close() {
      if (this.dirty && !await askConfirm({ title: 'Close without saving?', message: 'Your changes to this item will be lost.', confirmText: 'Close', danger: true })) return;
      this.$emit('close');
    },
    async save() {
      this.error = '';
      if (!this.item && this.items.some(it => it.name.trim().toLowerCase() === this.f.name.trim().toLowerCase())
        && !await askConfirm({ title: 'Add it again?', message: `There is already an item called ${this.f.name}.`, confirmText: 'Add anyway' })) return;
      this.busy = true;
      try {
        const r = await saveItem(me, this.f, this.item, this.items);
        toast(this.item ? 'Item saved' : `Item added as ${r.code}`);
        this.$emit('saved', r);
      } catch (e) { this.error = msg(e, 'save the item'); }
      this.busy = false;
    },
    async toggleActive() {
      const on = this.item.active === false;
      if (!on && !await askConfirm({ title: `Switch off ${this.item.name}?`, message: 'Staff can no longer request it. Its stock and log stay; you can switch it on again.', confirmText: 'Switch off' })) return;
      this.busy = true;
      try { await setItemActive(me, this.item, on); toast(on ? 'Switched on' : 'Switched off'); this.$emit('saved', { id: this.item.id }); }
      catch (e) { this.error = msg(e, 'change the item'); }
      this.busy = false;
    },
    async remove() {
      if (!await askConfirm({ title: `Delete ${this.item.name}?`, message: `${this.item.code || 'Its code'} is not given out again. This can't be undone.`, confirmText: 'Delete', danger: true })) return;
      this.busy = true;
      try { await deleteItem(me, this.item); toast('Item deleted'); this.$emit('deleted'); }
      catch (e) { this.error = msg(e, 'delete the item'); }
      this.busy = false;
    }
  }
};
</script>

<style scoped>
.if-top { display: flex; gap: 18px; align-items: flex-start; }
.if-pic-col { display: grid; gap: 6px; justify-items: center; }
.if-pic { width: 128px; height: 128px; border-radius: 12px; background: var(--hover); border: 1.5px dashed var(--border); display: grid; place-items: center; overflow: hidden; cursor: pointer; color: var(--muted); font-size: 13px; position: relative; }
.if-pic.need { border-color: var(--red); color: var(--red); }
.if-pic img { width: 100%; height: 100%; object-fit: cover; }
.if-pic-btn { position: absolute; left: 6px; right: 6px; bottom: 6px; height: 28px; border-radius: 6px; background: rgba(0, 0, 0, .6); color: #fff; font-size: 12px; font-weight: 600; display: grid; place-items: center; }
.if-req { font-size: 12px; font-weight: 600; color: var(--red); }
.if-main { flex: 1; min-width: 0; }
.if-2 { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 16px; }
.if-3 { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 0 16px; }
.if-code { display: flex; align-items: center; background: var(--head); color: var(--text-2); font-family: ui-monospace, Consolas, monospace; font-size: 13px; }
.if-newcat { display: flex; gap: 8px; flex-wrap: wrap; align-items: center; background: var(--accent-soft); border-radius: 10px; padding: 10px; margin: -6px 0 12px; }
.if-newcat .input:first-child { flex: 1 1 180px; }
.if-prefix { width: 90px; font-family: ui-monospace, Consolas, monospace; text-transform: uppercase; }
.if-wide { flex-basis: 100%; }
.if-price { margin: -8px 0 12px; }
.if-check { display: flex; gap: 8px; align-items: center; font-size: 14px; margin-bottom: 10px; }
.if-foot { justify-content: flex-end; }
.if-left { display: flex; gap: 8px; margin-right: auto; }
.if-del { color: var(--red); }
@media (max-width: 640px) {
  .if-top { flex-direction: column; }
  .if-2, .if-3 { grid-template-columns: minmax(0, 1fr); }
  .if-left { margin-right: 0; width: 100%; }
}
</style>
