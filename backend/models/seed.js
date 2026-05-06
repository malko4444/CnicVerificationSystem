const Vendor = require('./Vendor');

const DEFAULT_VENDORS = [
  { vendor_id: 'VENDOR001', vendor_name: 'Main Gate Scanner', location: 'Main Entrance', event_id: 'EVENT001' },
  { vendor_id: 'VENDOR002', vendor_name: 'VIP Entrance Scanner', location: 'VIP Gate', event_id: 'EVENT001' },
  { vendor_id: 'VENDOR003', vendor_name: 'Side Gate Scanner', location: 'Side Entrance', event_id: 'EVENT001' },
];

async function seedDefaultVendors() {
  for (const v of DEFAULT_VENDORS) {
    await Vendor.updateOne(
      { vendor_id: v.vendor_id },
      { $setOnInsert: { ...v, is_active: true } },
      { upsert: true }
    );
  }
  console.log(`Seed: ensured ${DEFAULT_VENDORS.length} default vendors.`);
}

module.exports = { seedDefaultVendors };
