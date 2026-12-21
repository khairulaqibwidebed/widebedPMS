# Edits to existing files (Calendar tab, Phase 1)

## 1. `src/lib/portfolio-access.js`

**Lines 11–12.** Add the Calendar tab after Units, plus a list of the tabs view-only roles get.

Before:
```js
export const ALL_PTABS = [{ key: 'overview', label: 'Overview' }, { key: 'units', label: 'Units' }, { key: 'owners', label: 'Owners' },
  { key: 'rates', label: 'Pool sharing' }, { key: 'audit', label: 'Audit log' }];   // 12 Nov 2026: Fees & rates and OTA commissions moved to Portfolio > Fees & Rates; only Pool Net Rental # % stays per property
```

After:
```js
export const ALL_PTABS = [{ key: 'overview', label: 'Overview' }, { key: 'units', label: 'Units' }, { key: 'calendar', label: 'Calendar' }, { key: 'owners', label: 'Owners' },
  { key: 'rates', label: 'Pool sharing' }, { key: 'audit', label: 'Audit log' }];   // 12 Nov 2026: Fees & rates and OTA commissions moved to Portfolio > Fees & Rates; only Pool Net Rental # % stays per property
// 21 Dec 2026: Calendar tab (after Units). View-only roles keep Overview, Units and Owners, picked by key (was the first 3).
const VIEW_PTABS = ['overview', 'units', 'owners'];
```

**Line 36.** Pick the view-only tabs by key. Otherwise, with Calendar at position 3, view-only roles would lose Owners.

Before:
```js
    PTABS: viewOnly ? ALL_PTABS.slice(0, 3) : ALL_PTABS,
```

After:
```js
    PTABS: viewOnly ? ALL_PTABS.filter(t => VIEW_PTABS.includes(t.key)) : ALL_PTABS,
```

## 2. `src/pages/Portfolio/Properties/PropertyPage.vue`

**After line 36** (the end of the Owners `<div>`), mount the tab. `v-if` means it only reads bookings once it is
opened. `:key` means the page's Refresh button (which raises `loadNo`) makes it read the bookings again:
```html
      <CalendarTab v-if="ptab === 'calendar'" :key="'cal' + loadNo" :property="property" :units="units" :owners="owners" :acc="acc" />
```

**Line 85.** Import it:
```js
import CalendarTab from './tabs/CalendarTab.vue';
```

**Line 92.** Add `CalendarTab` to `components`:
```js
  components: { PropertyPicker, OptionPicker, MonthPicker, RefreshButton, OwnersList, OwnerDrawer, PropertyDrawer, UnitDrawer, OverviewTab, UnitsTab, RatesTab, AuditTab, CheckInTab, CalendarTab },
```

Nothing else needs to change. The address `?ptab=calendar` already works, because `data()` accepts any key in
`acc.PTABS`.
