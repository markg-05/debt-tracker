// Settings for your copy of The Tab. Edit this file, commit it, and deploy.
//
// Everything here ends up in the browser, so nothing in it is secret: the
// Supabase publishable key can't read or write the tab without a signed-in
// account that holds a seat (see README.md → "How sync works").
window.TAB_CONFIG = {
  // Your Supabase project (Project Settings → API). Leave both empty to run
  // without sync: the tab then lives only on the device you're using.
  supabaseUrl: 'https://mhttvkgwttkjiqayxorw.supabase.co',
  supabaseKey: 'sb_publishable_x5JIDRNi-RTFxjlWMLmX2w_jtj8gO6Z',

  // The two people sharing the tab. Each phone can rename them in Settings.
  names: { a: 'Mark', b: 'Milo' },

  // ISO 4217 code and locale used to format amounts.
  currency: 'CAD',
  locale: 'en-CA', // shows CAD as plain $

  // Tags you can put on a debt. `icon` is one of:
  // cards, spade, fork, glass, car, ticket, home, bag, dots
  tags: [
    { id: 'poker', label: 'Poker', icon: 'spade' },
    { id: 'blackjack', label: 'Blackjack', icon: 'cards' },
    { id: 'food', label: 'Food', icon: 'fork' },
    { id: 'drinks', label: 'Drinks', icon: 'glass' },
    { id: 'ride', label: 'Ride', icon: 'car' },
    { id: 'tickets', label: 'Tickets', icon: 'ticket' },
    { id: 'other', label: 'Other', icon: 'dots' },
  ],

  // How a payment can be made. `icon` is one of: cash, transfer, card
  methods: [
    { id: 'cash', label: 'Cash', icon: 'cash' },
    { id: 'etransfer', label: 'E-transfer', icon: 'transfer' },
  ],

  // Quick-add buttons under the amount, in whole currency units.
  bumps: [5, 10, 20, 50, 100],
};
