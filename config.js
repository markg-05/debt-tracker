// Settings for your copy of The Tab. Edit this file, commit it, and deploy.
//
// Everything here ends up in the browser, so nothing in it is secret: the
// Supabase publishable key can't read or write anything without the passcode
// (see README.md → "How sync works").
window.TAB_CONFIG = {
  // Your Supabase project (Project Settings → API). Leave both empty to run
  // without sync: the tab then lives only on the device you're using.
  supabaseUrl: '', // e.g. 'https://abcdefghijklmnop.supabase.co'
  supabaseKey: '', // the publishable key, e.g. 'sb_publishable_…' (or the legacy anon key)

  // The two people sharing the tab. Each phone can rename them in Settings.
  names: { a: 'Alex', b: 'Sam' },

  // ISO 4217 code and locale used to format amounts.
  currency: 'USD',
  locale: undefined, // e.g. 'en-CA'; undefined uses the device's language

  // Tags you can put on a debt. `icon` is one of:
  // cards, spade, fork, glass, car, ticket, home, bag, dots
  tags: [
    { id: 'food', label: 'Food', icon: 'fork' },
    { id: 'drinks', label: 'Drinks', icon: 'glass' },
    { id: 'ride', label: 'Ride', icon: 'car' },
    { id: 'tickets', label: 'Tickets', icon: 'ticket' },
    { id: 'games', label: 'Games', icon: 'cards' },
    { id: 'other', label: 'Other', icon: 'dots' },
  ],

  // How a payment can be made. `icon` is one of: cash, transfer, card
  methods: [
    { id: 'cash', label: 'Cash', icon: 'cash' },
    { id: 'transfer', label: 'Transfer', icon: 'transfer' },
  ],

  // Quick-add buttons under the amount, in whole currency units.
  bumps: [5, 10, 20, 50, 100],
};
