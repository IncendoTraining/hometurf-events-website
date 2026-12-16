// HomeTurf Events — booking page logic (plain JS, no framework)
// Persists bookings to Supabase so a booked date/time is shown as taken for every visitor.

const SUPABASE_URL = 'https://ykgsgdluushttqtmvvji.supabase.co';
const SUPABASE_KEY = 'sb_publishable_VrJWlNWU-ZIGcdwVLtNCxQ_allWKR1a';

// Real photos from past events, shown in the homepage gallery. Each photo can
// carry more than one category tag (e.g. a race-car birthday shot is both
// "Birthday" and "Decor") so it can show up under more than one filter chip.
// Add new entries here as more photos come in — no other code needs to change.
const galleryPhotos = [
  { src: './assets/gallery/gallery-01.jpg', alt: 'Ball pit and soft-play area set up for a kids birthday party', categories: ['Birthday', 'Venue'] },
  { src: './assets/gallery/gallery-02.jpg', alt: 'Race-car themed party table setup with bubble tent and balloon garland', categories: ['Birthday', 'Decor'] },
  { src: './assets/gallery/gallery-03.jpg', alt: 'Race-car themed drinks station with checkered flag bunting', categories: ['Birthday', 'Decor'] },
  { src: './assets/gallery/gallery-04.jpg', alt: 'First birthday race-car themed dessert table and balloon backdrop', categories: ['Birthday', 'Decor'] },
  { src: './assets/gallery/gallery-05.jpg', alt: 'Winding garden pathway through lush greenery at the venue', categories: ['Venue'] },
  { src: './assets/gallery/gallery-06.jpg', alt: 'Close-up of a floral first birthday cake topper', categories: ['Birthday', 'Decor'] },
  { src: './assets/gallery/gallery-07.jpg', alt: 'Wildflower themed first birthday balloon backdrop and dessert display', categories: ['Birthday', 'Decor'] },
  { src: './assets/gallery/gallery-08.jpg', alt: 'Garden pathway leading to a fountain at the venue', categories: ['Venue'] },
  { src: './assets/gallery/gallery-09.jpg', alt: 'Bubble tent and play area view from the garden seating', categories: ['Venue'] },
  { src: './assets/gallery/gallery-10.jpg', alt: 'Outdoor lounge seating area with umbrella at the venue', categories: ['Venue'] },
  { src: './assets/gallery/gallery-11.jpg', alt: 'Wide view of bubble tent, play equipment and balloon backdrop at a first birthday', categories: ['Birthday', 'Venue'] },
  { src: './assets/gallery/gallery-12.jpg', alt: 'Personalised floral party favor box', categories: ['Birthday', 'Decor'] },
  { src: './assets/gallery/gallery-13.jpg', alt: 'Crayon and rainbow themed first birthday balloon backdrop wide view', categories: ['Birthday', 'Decor', 'Venue'] },
  { src: './assets/gallery/gallery-14.jpg', alt: 'White bouncy castle with pink and teal balloon garland', categories: ['Birthday', 'Venue'] },
  { src: './assets/gallery/gallery-15.jpg', alt: 'Sand and water play wall with funnels and pipes', categories: ['Venue'] },
  { src: './assets/gallery/gallery-16.jpg', alt: 'Welcome balloon sign for a first birthday party', categories: ['Birthday', 'Decor'] },
  { src: './assets/gallery/gallery-17.jpg', alt: 'Kids and a dad playing at the jungle gym and sandpit', categories: ['Birthday', 'Venue'] },
  { src: './assets/gallery/gallery-18.jpg', alt: 'Pink happy birthday banner above a coffee bar setup', categories: ['Birthday', 'Decor'] },
  { src: './assets/gallery/gallery-19.jpg', alt: 'Baby Gerhardt baby shower dessert table with teddy bears and flowers', categories: ['Baby Shower', 'Decor'] },
  { src: './assets/gallery/gallery-20.jpg', alt: 'Wide venue shot with crayon themed balloon backdrop and ball pit', categories: ['Venue', 'Decor'] },
  { src: './assets/gallery/gallery-21.jpg', alt: 'Indoor playroom with colourful rainbow foam mats', categories: ['Venue'] },
  { src: './assets/gallery/gallery-22.jpg', alt: 'Baby shower close-up with teddy bear, baby blocks and citrus fruit styling', categories: ['Baby Shower', 'Decor'] },
  { src: './assets/gallery/gallery-23.jpg', alt: 'Favor box detail against a crayon themed first birthday backdrop', categories: ['Birthday', 'Decor'] },
  { src: './assets/gallery/gallery-24.jpg', alt: 'Girl smiling on a rope bridge at the jungle gym', categories: ['Birthday', 'Venue'] },
  { src: './assets/gallery/gallery-25.jpg', alt: 'Pink ONE themed birthday cookies and personalised favor boxes', categories: ['Birthday', 'Decor'] },
  { src: './assets/gallery/gallery-26.jpg', alt: 'Kids playing inside a white bouncy castle', categories: ['Birthday', 'Venue'] },
  { src: './assets/gallery/gallery-27.jpg', alt: 'Close-up of fresh strawberry, pineapple and blueberry fruit skewers', categories: ['Birthday', 'Decor'] },
  { src: './assets/gallery/gallery-28.jpg', alt: 'Jungle themed powder room with tropical wallpaper', categories: ['Venue'] },
  { src: './assets/gallery/gallery-29.jpg', alt: 'Children playing on the jungle gym climbing frame and sandpit', categories: ['Birthday', 'Venue'] },
  { src: './assets/gallery/gallery-30.jpg', alt: 'Kids birthday party table set up with bubble tent and balloon garland', categories: ['Birthday', 'Venue'] },
  { src: './assets/gallery/gallery-31.jpg', alt: 'Full party snack and finger food spread on wooden platters', categories: ['Birthday', 'Decor'] },
  { src: './assets/gallery/gallery-32.jpg', alt: 'Full snack table spread with pastries, sausages and savoury bites', categories: ['Birthday', 'Decor'] },
];
let activeGalleryFilter = 'All';

const state = {
  submitted: false,
  submitting: false,
  submitError: '',
  viewYear: new Date().getFullYear(),
  viewMonth: new Date().getMonth(),
  selectedDay: null,
  selectedTime: null,
  activeCategory: 'Kids Birthday',
  // Sprout (venue hire only) is the base package — pre-selected so visitors
  // always start from "venue + whatever add-ons you want" and can switch to
  // a bigger package, or add extras on top, from there.
  selectedPackage: 'Sprout',
  selectedAddons: {},
  openAddonGroup: null, // name of the single accordion section currently expanded (or null if none)
  termsAccepted: false,
  bookedSlots: [], // [{booking_date:'YYYY-MM-DD', time_slot, status}]
};

const timeSlotLabels = [
  '09:00 – 12:00', '10:00 – 13:00', '11:00 – 14:00',
  '12:00 – 15:00', '13:00 – 16:00', '14:00 – 17:00',
];
const weekdayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const monthNames = ['January','February','March','April','May','June','July','August','September','October','November','December'];
const categories = ['Kids Birthday', 'Bridal', 'Baby Shower'];
// "Off-Site Decor" is a 4th pill alongside the real package categories, but
// it's not a package category at all — selecting it swaps the whole Packages
// section over to the separate off-site decor tier info + inquiry form
// (see renderCategories/render below). It deliberately never appears in
// `categories` or `categoryToEventType`, since neither the package grid nor
// the auto-filled Event Type logic applies to it.
const OFFSITE_TAB = 'Off-Site Decor';
const offsiteTiers = [
  { name: 'Bud', price: 'R3,000', image: './assets/offsite-tiers/bud.jpg', includes: ['Curated balloon garland', 'Custom backdrop', 'Themed prop or plinth', 'Styling touches'] },
  { name: 'Bloom', price: 'R4,500', image: './assets/offsite-tiers/bloom.jpg', includes: ['Fuller balloon garland', 'Double backdrop panels', 'Themed prop + plinth', 'Styling touches'] },
  { name: 'Blossom', price: 'R7,500', image: './assets/offsite-tiers/blossom.jpg', includes: ['Large balloon garland', 'Multi-panel backdrop', 'Themed props + plinths', 'Styling touches'] },
  { name: 'Wildflower', price: 'From R9,000', image: './assets/offsite-tiers/wildflower.jpg', includes: ['Large balloon garland', 'Multi-panel backdrop', 'Multiple props + plinths', 'Fully custom styling & extras'] },
];
// Maps the package-category tab (Step 2) to the matching "Event Type" wording,
// so the booking form can fill that field in automatically instead of asking
// the visitor to answer essentially the same question twice.
const categoryToEventType = {
  'Kids Birthday': 'Kids Birthday Party',
  'Bridal': 'Bridal Shower',
  'Baby Shower': 'Baby Shower',
};
let eventTypeManualOverride = false; // true once the visitor clicks "Change"

const packages = [
  { name: 'Sprout', category: 'Kids Birthday', price: 'R 3,500', meta: '3 hours  •  Venue hire only', blurb: 'Just the venue — bring your own decor and build a fully custom party your way.', includes: [
    'If decor is done by us: 3 hours venue hire, we handle setup & breakdown',
    'Gate opens 15 min before start, closes 15 min after your slot',
    'Additional time charged at R1,500/hour',
    'If using external providers: 30 min setup, 2 hours venue hire, 30 min breakdown (includes delivery & collection of all items and catering)',
  ] },
  { name: 'Splash', category: 'Kids Birthday', price: 'R 4,750', meta: '3 hours  •  Venue + 3 splash pools', blurb: 'A playful outdoor package with three splash pools in different sizes.', includes: [
    'Venue hire',
    '3 splash pools of different sizes',
  ] },
  { name: 'Bud', category: 'Kids Birthday', price: 'R 8,500', meta: '3 hours  •  Styled celebration', blurb: 'A beautifully styled starting point for a special celebration.', includes: [
    '3 hours of venue time',
    'Digital invite & A2 welcome sign',
    'Custom single-tier cake with topper',
    'Balloon garland',
    'Themed 1-arch backdrop with cutout & name',
    'Parking attendant & cleaner',
  ] },
  { name: 'Bloom', category: 'Kids Birthday', price: 'R 12,000', meta: '3 hours  •  Up to 20 children', blurb: 'A complete party setup with treats, styling, and thoughtful details.', includes: [
    '3 hours of venue time',
    'Digital invite & A2 welcome sign',
    '20x 2D filled party packs',
    '20x custom waters & 20x cupcakes',
    'Custom single-tier cake',
    'Balloon garland',
    'Themed 2-arch backdrop with cutout & name',
    'Parking attendant & cleaner',
  ] },
  { name: 'Blossom', category: 'Kids Birthday', price: 'R 19,000', meta: '3 hours  •  Up to 30 children', blurb: 'An immersive celebration with softplay, a bubble house, and custom treats.', includes: [
    '3 hours of venue time',
    'Digital invite & A2 welcome sign',
    'Custom single-tier cake with topper',
    '2 balloon garlands',
    'Themed 3-arch backdrop with cutouts & name',
    'Softplay setup',
    'Bubble house with attendant',
    '30x custom waters, 20x cake pops with custom toppers',
    '20x 3D filled party packs',
    'Parking attendant & cleaner',
  ], popular: true },
  { name: 'Wildflower', category: 'Kids Birthday', price: 'R 30,000', meta: '4 hours  •  Up to 30 children', blurb: 'Our fullest kids party experience, from planning through pack-down.', includes: [
    '4 hours of venue time',
    'Digital invite & A2 welcome sign',
    'Softplay setup & bubble house with attendant',
    'Jumping castle with balloon garland',
    '20x 3D luxe filled party packs, 30x custom waters',
    'Custom single-tier cake with topper, 20x themed cookies',
    '2 large balloon garlands',
    'Custom themed 4-arch backdrop with cutout & name',
    '3 plinths with cake stands, custom decor & elements',
    '15 kids table & chair setup with themed plates & cups',
    'Bubble machine',
    '2 hours of party planning & logistics organisation',
    'Parking attendant & cleaner',
  ] },
  { name: 'Bridal', category: 'Bridal', price: 'R 6,500', meta: '3 hours  •  Venue + bridal styling', blurb: 'A softly styled bridal celebration with the essentials covered.', includes: [
    '3 hours venue hire',
    'Digital invite & welcome sign',
    'Themed backdrop & balloon garland',
    'Bridal sash',
  ] },
  { name: 'Bridal 2.0', category: 'Bridal', price: 'R 16,500', meta: '3 hours  •  Full bridal setup', blurb: 'An elevated bridal package with treats, games, and photobooth details.', includes: [
    '3 hours venue hire',
    'Digital invite & welcome sign',
    'Themed backdrop & balloon garland',
    'Bridal sash',
    'Cake, cake topper, 12 cupcakes & 6 cupcake toppers',
    'Printed game, food & drinks signs',
    'Photobooth props & a chair for the bride',
    '4x large quiches',
  ] },
  { name: 'Baby', category: 'Baby Shower', price: 'R 6,500', meta: '3 hours  •  Venue + baby-shower styling', blurb: 'A welcoming baby shower setup with a fresh, thoughtful feel.', includes: [
    '3 hours venue hire',
    'Digital invite & welcome sign',
    'Themed backdrop & balloon garland',
    'Flowers as decor',
  ] },
  { name: 'Baby 2.0', category: 'Baby Shower', price: 'R 16,500', meta: '3 hours  •  Full baby-shower setup', blurb: 'A complete baby shower with treats, games, decor, and a Momosa bar.', includes: [
    '3 hours venue hire',
    'Digital invite & welcome sign',
    'Themed backdrop, balloon garland & themed decor',
    'Cake, cake topper, 12 cupcakes & 6 cupcake toppers',
    'Printed game, food & drinks signs, thank-you sign',
    '"Momosa" bar setup',
    '4x large quiches',
  ] },
];

const addonGroups = [
  { group: 'Activity Add On', items: [
    { id: 'jumping_castle', label: 'Jumping Castle', note: 'R1,500' },
    { id: 'bubble_house', label: 'Bubble House (incl. 100 theme balloons)', note: 'R2,500' },
    { id: 'soft_play', label: 'Soft Play', note: 'R1,250' },
    { id: 'jewellery_making', label: 'Jewellery Making', note: 'POR' },
    { id: 'kids_makeup', label: 'Kids Makeup Class', note: 'POR' },
    { id: 'bunny_petting', label: 'Bunny Petting', note: 'R3,500' },
    { id: 'sensory_play', label: 'Themed Sensory Play', note: 'POR' },
    { id: 'splash_large', label: 'Water Play Inflatable Pool (Large)', note: 'R750' },
    { id: 'splash_medium', label: 'Water Play Inflatable Pool (Medium)', note: 'R500' },
    { id: 'extra_venue_time', label: 'Extra Venue Time (per hour)', note: 'R1,500' },
  ]},
  { group: 'Decor Add On', items: [
    { id: 'party_boxes_2d', label: '2D Party Boxes', note: 'Quote on request' },
    { id: 'party_boxes_3d', label: '3D Party Boxes', note: 'Quote on request' },
    { id: 'balloons', label: 'Balloons', note: 'Quote on request' },
    { id: 'custom_signs', label: 'Custom Signs (A0–A5)', note: 'Quote on request' },
    { id: 'personalized_cups', label: 'Personalized Cups (Packs of 10)', note: 'Quote on request' },
    { id: 'personalized_plates', label: 'Personalized Plates (Packs of 10)', note: 'Quote on request' },
    { id: 'letter_3d', label: '3D Letter Custom to Theme', note: 'Quote on request' },
    { id: 'milkshake_labels', label: 'Milkshake/Water Labels', note: 'Quote on request' },
    { id: 'custom_water_bottles', label: 'Custom Water Bottles (incl. labels)', note: 'Quote on request' },
    { id: 'bunting_3d_hb', label: '3D Happy Birthday Bunting', note: 'Quote on request' },
    { id: 'bunting_3d_theme', label: '3D Theme Bunting', note: 'Quote on request' },
    { id: 'bunting_print_hb', label: 'Printed Happy Birthday Bunting', note: 'Quote on request' },
    { id: 'bunting_print_theme', label: 'Printed Theme Bunting', note: 'Quote on request' },
    { id: 'party_hat', label: 'Custom Party Hat/Crown', note: 'Quote on request' },
    { id: 'tented_food_cards', label: 'Tented Food Cards (10)', note: 'Quote on request' },
    { id: 'straws_cutouts', label: 'Straws with Theme Cutouts (10)', note: 'Quote on request' },
    { id: 'thank_you_cards', label: 'Thank You Cards (10)', note: 'Quote on request' },
    { id: 'photo_booth_props', label: 'Photo Booth Props', note: 'Quote on request' },
    { id: 'custom_backdrop', label: 'Custom Party Backdrop', note: 'Quote on request' },
    { id: 'cutouts_a1', label: 'A1 Party Cutouts (To Buy)', note: 'Quote on request' },
    { id: 'placemats_a3', label: 'Custom A3 Placemats', note: 'Quote on request' },
    { id: 'countdown_photo', label: '12 Month Themed Photo Countdown', note: 'Quote on request' },
    { id: 'bubble_machine', label: 'Bubble Machine', note: 'Quote on request' },
    { id: 'custom_decor_elements', label: 'Custom Decor & Elements', note: 'Quote on request' },
  ]},
  { group: 'Furniture Add On', items: [
    { id: 'trestle_folding', label: 'Kids Folding Trestle Table (1.2m x 60cm)', note: 'R200' },
    { id: 'trestle_white', label: 'Kids White Wooden Trestle Table (1.8m x 75cm)', note: 'R400' },
    { id: 'chairs_tiffany', label: 'Kids Tiffany/Crossback/Wimbledon/Mammut Chairs', note: 'R40' },
    { id: 'chairs_ghost', label: 'Kids Clear Ghost Chairs/Metal Bow Chairs', note: 'R50' },
    { id: 'candy_cart', label: 'Small Candy Cart', note: 'R750' },
    { id: 'box_stand', label: 'A-Frame Party Box Stand', note: 'R400' },
    { id: 'plinths_cake_stands', label: 'Plinths with Cake Stands', note: 'Quote on request' },
  ]},
  { group: 'Catering Add On', items: [
    { id: 'custom_cake', label: 'Custom Cake', note: 'From R1,500' },
    { id: 'custom_cookies', label: 'Custom Cookies', note: 'R45/cookie' },
    { id: 'cupcakes', label: 'Cupcakes', note: 'R25/cupcake' },
    { id: 'cake_topper_3d', label: '3D Cake Topper', note: 'R350' },
    { id: 'adult_catering', label: "Adult's Food Catering", note: 'POR' },
    { id: 'kids_catering', label: "Children's Food Catering", note: 'POR' },
    { id: 'barista_cash', label: 'Barista Station — Cash Bar', note: 'R1,700' },
    { id: 'barista_30', label: 'Barista Station — 30 Cups Included', note: 'R2,700' },
    { id: 'barista_50', label: 'Barista Station — 50 Cups Included', note: 'R3,350' },
    { id: 'momosa_bar', label: '"Momosa" Bar Setup', note: 'Quote on request' },
  ]},
  { group: 'Party Add On', items: [
    { id: 'photography', label: 'Photography (2hrs, HomeTurf Media)', note: 'R3,500' },
    { id: 'video', label: 'Video — 2min highlight (2hrs, HomeTurf Media)', note: 'R3,500' },
    { id: 'child_minder', label: 'Child Minder', note: 'R500' },
  ]},
];
const addonDefs = addonGroups.flatMap((g) => g.items);

// Which add-on ids come bundled free with each package (auto-ticked + locked so guests don't double-pick/pay)
const packageIncludedAddons = {
  Sprout: [],
  Splash: ['splash_medium', 'splash_large'],
  Bud: ['balloons', 'custom_backdrop', 'custom_cake'],
  Bloom: ['party_boxes_2d', 'custom_water_bottles', 'balloons', 'custom_backdrop', 'custom_cake', 'cupcakes'],
  Blossom: ['soft_play', 'bubble_house', 'custom_water_bottles', 'balloons', 'custom_backdrop', 'party_boxes_3d', 'custom_cake'],
  Wildflower: ['soft_play', 'bubble_house', 'jumping_castle', 'party_boxes_3d', 'custom_water_bottles', 'balloons', 'custom_backdrop', 'custom_cake', 'custom_cookies', 'trestle_folding', 'chairs_tiffany', 'plinths_cake_stands', 'custom_decor_elements', 'bubble_machine', 'extra_venue_time'],
  Bridal: ['custom_backdrop', 'balloons'],
  'Bridal 2.0': ['custom_backdrop', 'balloons', 'custom_cake', 'cake_topper_3d', 'cupcakes', 'photo_booth_props'],
  Baby: ['custom_backdrop', 'balloons'],
  'Baby 2.0': ['custom_backdrop', 'balloons', 'custom_decor_elements', 'custom_cake', 'cake_topper_3d', 'cupcakes', 'barista_cash', 'momosa_bar'],
};

function escapeHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}
function isoDate(year, month, day) {
  const mm = String(month + 1).padStart(2, '0');
  const dd = String(day).padStart(2, '0');
  return `${year}-${mm}-${dd}`;
}

function render() {
  const isOffsite = state.activeCategory === OFFSITE_TAB;
  renderSelectedBanner(isOffsite);
  renderCategories();

  // Off-Site Decor swaps out the package grid + add-ons entirely for its own
  // tier cards + inquiry form — it's a separate workflow, not another
  // package category, so none of the venue-booking rendering below applies.
  document.getElementById('pkg-cards').style.display = isOffsite ? 'none' : '';
  document.getElementById('pkg-addons-block').style.display = isOffsite ? 'none' : '';
  document.getElementById('offsite-decor-block').style.display = isOffsite ? 'flex' : 'none';

  document.getElementById('pkg-section-eyebrow').textContent = isOffsite ? 'Off-Site Decor' : 'Party Packages';
  document.getElementById('pkg-section-heading').textContent = isOffsite ? 'Bring HomeTurf styling to your venue' : 'Choose your perfect package';
  document.getElementById('pkg-section-subtext').textContent = isOffsite
    ? "Delivered and installed at your venue — colours, themes, and styling are fully customizable. Pick a tier below, then send us your details."
    : 'Pick your type of celebration below to see the packages built for it. Every package includes the venue time and inclusions shown — add extras to make it yours.';

  if (isOffsite) {
    renderOffsiteTierCards();
  } else {
    renderPackageCards();
    renderAddonGroups();
  }

  renderCalendar();
  renderTimeSlots();
  renderSelectionSummary();
  renderSubmitState();
  syncHiddenFields();
}

function renderSelectedBanner(isOffsite) {
  const el = document.getElementById('pkg-selected-banner');
  // Off-Site Decor is a separate inquiry flow — it never has a selected
  // venue package, so the "✓ [package] selected" banner never belongs here,
  // even if a package was selected earlier on another tab.
  if (isOffsite || !state.selectedPackage) { el.innerHTML = ''; return; }
  const pkg = packages.find((p) => p.name === state.selectedPackage);
  const label = pkg ? `${pkg.name} — ${pkg.price}` : state.selectedPackage;
  el.innerHTML = `
    <div class="card" style="padding:18px 24px;background:var(--sage);color:#fff;border:none;display:flex;flex-wrap:wrap;gap:10px;align-items:center;justify-content:center;text-align:center;">
      <span style="font-weight:700;font-size:14.5px;">✓ ${escapeHtml(label)} selected</span>
      <span style="font-size:13.5px;opacity:.9;">Have a look at the add-ons and policies below, then confirm everything in the booking form.</span>
    </div>`;
}

function renderCategories() {
  const el = document.getElementById('pkg-categories');
  el.innerHTML = '';
  // Off-Site Decor gets its own visual treatment — a dashed, navy-accented
  // pill set apart with a thin divider — so it reads as a different kind of
  // request (an off-site quote inquiry), not just a 4th venue package.
  categories.forEach((cat) => {
    const isActive = cat === state.activeCategory;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = cat;
    btn.style.cssText = `padding:10px 20px;border-radius:999px;font-size:13.5px;font-weight:700;cursor:pointer;background:${isActive ? 'var(--sage)' : '#fff'};color:${isActive ? '#fff' : 'var(--ink)'};border:1.5px solid ${isActive ? 'var(--sage)' : 'var(--line)'};`;
    btn.addEventListener('click', () => { state.activeCategory = cat; render(); });
    el.appendChild(btn);
  });

  const divider = document.createElement('span');
  divider.setAttribute('aria-hidden', 'true');
  divider.style.cssText = 'width:1px;height:28px;align-self:center;background:var(--line);margin:0 4px;';
  el.appendChild(divider);

  const isOffsiteActive = state.activeCategory === OFFSITE_TAB;
  const offsiteBtn = document.createElement('button');
  offsiteBtn.type = 'button';
  offsiteBtn.textContent = 'Off-Site Decor';
  offsiteBtn.style.cssText = `padding:10px 20px;border-radius:999px;font-size:13.5px;font-weight:700;cursor:pointer;background:${isOffsiteActive ? 'var(--navy)' : '#fff'};color:${isOffsiteActive ? '#fff' : 'var(--navy)'};border:1.5px dashed ${isOffsiteActive ? 'var(--navy)' : 'var(--navy-light)'};`;
  offsiteBtn.addEventListener('click', () => { state.activeCategory = OFFSITE_TAB; render(); });
  el.appendChild(offsiteBtn);
}

function renderOffsiteTierCards() {
  const el = document.getElementById('offsite-tier-cards');
  el.innerHTML = '';
  offsiteTiers.forEach((tier) => {
    const card = document.createElement('div');
    card.className = 'card';
    card.style.cssText = 'padding:0;display:flex;flex-direction:column;gap:14px;overflow:hidden;';
    const includesHtml = tier.includes.map((t) => `<li style="margin-bottom:3px;">${escapeHtml(t)}</li>`).join('');
    const imageHtml = tier.image
      ? `<img src="${escapeHtml(tier.image)}" alt="${escapeHtml(tier.name)} off-site decor setup example" loading="lazy" style="width:100%;height:220px;object-fit:contain;object-position:center;background:var(--cream);display:block;">`
      : '';
    card.innerHTML = `
      ${imageHtml}
      <div style="padding:${tier.image ? '0 28px 28px' : '28px'};display:flex;flex-direction:column;gap:14px;">
        <h3 style="margin:0;font-size:20px;">${escapeHtml(tier.name)}</h3>
        <span style="font-size:26px;font-weight:800;">${escapeHtml(tier.price)}</span>
        <span style="font-size:12px;font-weight:800;color:var(--ink-soft);text-transform:uppercase;letter-spacing:.04em;">Includes</span>
        <ul style="margin:0;padding-left:18px;font-size:13px;color:var(--ink-soft);line-height:1.65;">${includesHtml}</ul>
      </div>
    `;
    el.appendChild(card);
  });
}

function renderPackageCards() {
  const el = document.getElementById('pkg-cards');
  el.innerHTML = '';
  const visible = packages.filter((p) => p.category === state.activeCategory);
  visible.forEach((p) => {
    const isPopular = !!p.popular;
    const isSelected = state.selectedPackage === p.name;
    const card = document.createElement('div');
    card.className = 'card';
    card.style.cssText = `padding:28px;display:flex;flex-direction:column;gap:14px;position:relative;${isPopular ? 'border:2px solid var(--sage);' : ''}`;
    const includesHtml = p.includes.map((t) => `<li style="margin-bottom:3px;">${escapeHtml(t)}</li>`).join('');
    const btnLabel = isSelected ? 'Selected ✓' : 'Select ' + p.name;
    const btnStyle = `margin-top:auto;display:inline-flex;justify-content:center;align-items:center;padding:12px 20px;border-radius:999px;font-size:14px;font-weight:700;cursor:pointer;border:none;${isSelected ? 'background:var(--sage-dark);color:#fff;' : (isPopular ? 'background:var(--sage);color:#fff;' : 'background:var(--ink);color:#fff;')}`;
    card.innerHTML = `
      ${isPopular ? '<span style="position:absolute;top:-13px;left:28px;background:var(--sage);color:#fff;font-size:11px;font-weight:800;letter-spacing:.08em;padding:5px 14px;border-radius:999px;">MOST POPULAR</span>' : ''}
      <h3 style="margin:6px 0 0;font-size:20px;">${escapeHtml(p.name)}</h3>
      <p style="margin:0;color:var(--ink-soft);font-size:14px;line-height:1.5;">${escapeHtml(p.blurb)}</p>
      <span style="font-size:26px;font-weight:800;">${escapeHtml(p.price)}</span>
      <span style="font-size:13px;color:var(--ink-soft);">${escapeHtml(p.meta)}</span>
      <ul style="margin:0;padding-left:18px;font-size:13px;color:var(--ink-soft);line-height:1.65;">${includesHtml}</ul>
      <button type="button" style="${btnStyle}">${escapeHtml(btnLabel)}</button>
    `;
    card.querySelector('button').addEventListener('click', () => pickPackage(p.name));
    el.appendChild(card);
  });
}

function pickPackage(name) {
  if (state.selectedPackage === name) {
    state.selectedPackage = null;
    render();
    return;
  }
  const included = packageIncludedAddons[name] || [];
  included.forEach((id) => { state.selectedAddons[id] = true; });
  state.selectedPackage = name;
  render();
}

function toggleAddon(id) {
  const included = packageIncludedAddons[state.selectedPackage] || [];
  if (included.includes(id)) return;
  state.selectedAddons[id] = !state.selectedAddons[id];
  render();
}

function toggleAddonGroup(groupName) {
  // Only one accordion section open at a time: clicking the open one closes it,
  // clicking a different one opens it and closes whichever was open before.
  const opening = state.openAddonGroup !== groupName;
  state.openAddonGroup = opening ? groupName : null;
  render();
  if (opening) {
    // Keep the just-opened section's header pinned at the top of the view
    // (just below the sticky nav) instead of leaving the scroll position
    // wherever it was, which can land anywhere once the layout above shifts.
    requestAnimationFrame(() => {
      const wrap = document.querySelector(`[data-addon-group="${CSS.escape(groupName)}"]`);
      if (!wrap) return;
      const nav = document.querySelector('[style*="position:sticky"][style*="z-index:100"]');
      const navHeight = nav ? nav.getBoundingClientRect().height : 0;
      const top = wrap.getBoundingClientRect().top + window.scrollY - navHeight - 12;
      window.scrollTo({ top, behavior: 'smooth' });
    });
  }
}

function renderAddonGroups() {
  const el = document.getElementById('addon-groups');
  el.innerHTML = '';
  const includedIds = packageIncludedAddons[state.selectedPackage] || [];
  addonGroups.forEach((grp) => {
    const selectedCount = grp.items.filter((a) => includedIds.includes(a.id) || !!state.selectedAddons[a.id]).length;
    const isOpen = state.openAddonGroup === grp.group;

    const wrap = document.createElement('div');
    wrap.dataset.addonGroup = grp.group;
    wrap.style.cssText = 'display:flex;flex-direction:column;border:1.5px solid var(--line);border-radius:14px;overflow:hidden;background:#fff;';

    // Header (click to expand/collapse)
    const header = document.createElement('button');
    header.type = 'button';
    header.style.cssText = 'display:flex;align-items:center;justify-content:space-between;gap:12px;width:100%;padding:16px 20px;background:none;border:none;cursor:pointer;text-align:left;font:inherit;';
    header.innerHTML = `
      <span style="display:flex;align-items:center;gap:10px;font-size:14.5px;font-weight:800;color:var(--ink);text-transform:uppercase;letter-spacing:.04em;">
        ${escapeHtml(grp.group)}
        ${selectedCount > 0 ? `<span style="background:var(--sage);color:#fff;font-size:12px;font-weight:700;border-radius:999px;padding:2px 10px;text-transform:none;letter-spacing:normal;">${selectedCount} selected</span>` : ''}
      </span>
      <span style="display:inline-flex;transition:transform .15s ease;transform:rotate(${isOpen ? '180deg' : '0deg'});color:var(--ink-soft);font-size:14px;">▼</span>
    `;
    header.addEventListener('click', () => toggleAddonGroup(grp.group));
    wrap.appendChild(header);

    if (isOpen) {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;flex-wrap:wrap;gap:12px;padding:0 20px 20px;';
      grp.items.forEach((a) => {
        const isIncluded = includedIds.includes(a.id);
        const isOn = isIncluded || !!state.selectedAddons[a.id];
        let bg = '#fff', border = 'var(--line)', textColor = 'var(--ink)', cursor = 'pointer';
        if (isIncluded) { bg = 'var(--sage-dark)'; border = 'var(--sage-dark)'; textColor = '#fff'; cursor = 'default'; }
        else if (isOn) { border = 'var(--sage)'; }
        const boxStyle = `width:16px;height:16px;border-radius:4px;display:inline-flex;align-items:center;justify-content:center;font-size:10px;color:${isIncluded ? 'var(--sage-dark)' : '#fff'};background:${isIncluded ? '#fff' : (isOn ? 'var(--sage)' : 'transparent')};border:1.5px solid ${isIncluded ? '#fff' : (isOn ? 'var(--sage)' : 'var(--line)')};`;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.style.cssText = `display:flex;align-items:flex-start;gap:8px;padding:12px 18px;border-radius:18px;font-size:14px;font-weight:600;cursor:${cursor};background:${bg};border:1.5px solid ${border};color:${textColor};text-align:left;max-width:100%;box-sizing:border-box;`;
        btn.innerHTML = `<span style="${boxStyle}flex:none;margin-top:2px;">${isOn ? '✓' : ''}</span><span style="min-width:0;overflow-wrap:break-word;">${escapeHtml(a.label)} <span style="opacity:.85;font-weight:400;">· ${escapeHtml(isIncluded ? 'Included in package' : a.note)}</span></span>`;
        btn.addEventListener('click', () => toggleAddon(a.id));
        row.appendChild(btn);
      });
      wrap.appendChild(row);
    }

    el.appendChild(wrap);
  });
}

function prevMonth() {
  state.viewMonth -= 1;
  if (state.viewMonth < 0) { state.viewMonth = 11; state.viewYear -= 1; }
  state.selectedDay = null;
  state.selectedTime = null;
  render();
}
function nextMonth() {
  state.viewMonth += 1;
  if (state.viewMonth > 11) { state.viewMonth = 0; state.viewYear += 1; }
  state.selectedDay = null;
  state.selectedTime = null;
  render();
}

function isSlotBooked(dateIso, timeLabel) {
  return state.bookedSlots.some((b) => b.booking_date === dateIso && (timeLabel ? b.time_slot === timeLabel : true));
}
function isDayFullyBooked(dateIso) {
  // Only one party per day: as soon as a single (non-cancelled) booking exists
  // for a date, the whole day is blocked on the calendar — not just that one
  // time slot — since a second party can't run alongside the first.
  return state.bookedSlots.some((b) => b.booking_date === dateIso);
}

function pickDay(day, isPast, isBooked) {
  if (isPast || isBooked) return;
  state.selectedDay = day;
  state.selectedTime = null;
  render();
}
function pickTime(label, disabled) {
  if (state.selectedDay == null || disabled) return;
  state.selectedTime = label;
  render();
}

// Calendar grid runs Monday→Sunday, so dow (JS's 0=Sun..6=Sat) is remapped
// to a Monday-first column index (0=Mon..6=Sun) wherever the grid is laid out.
function mondayFirstIndex(dow) {
  return (dow + 6) % 7;
}

function renderCalendarWeekdayHeader() {
  const headerEl = document.getElementById('cal-weekday-header');
  if (headerEl.childElementCount) return; // static — only needs building once
  for (let col = 0; col < 7; col++) {
    const dow = (col + 1) % 7; // col 0 -> Mon(1), ... col 6 -> Sun(0)
    const isWeekend = dow === 0 || dow === 6;
    const span = document.createElement('span');
    span.textContent = weekdayNames[dow][0];
    span.title = weekdayNames[dow];
    span.setAttribute('aria-hidden', 'true');
    span.style.cssText = `text-align:center;font-size:11px;font-weight:800;color:${isWeekend ? 'var(--sage-dark)' : 'var(--ink-soft)'};opacity:${isWeekend ? '1' : '.55'};`;
    headerEl.appendChild(span);
  }
}

function renderCalendar() {
  renderCalendarWeekdayHeader();
  document.getElementById('cal-month-label').textContent = `${monthNames[state.viewMonth]} ${state.viewYear}`;
  const el = document.getElementById('cal-cells');
  el.innerHTML = '';
  const daysInMonth = new Date(state.viewYear, state.viewMonth + 1, 0).getDate();
  const firstDow = mondayFirstIndex(new Date(state.viewYear, state.viewMonth, 1).getDay());
  const todayD = new Date();
  todayD.setHours(0, 0, 0, 0);

  // Leading blanks so day 1 lines up under its correct weekday column.
  for (let i = 0; i < firstDow; i++) {
    const blank = document.createElement('span');
    el.appendChild(blank);
  }

  for (let d = 1; d <= daysInMonth; d++) {
    const dateObj = new Date(state.viewYear, state.viewMonth, d);
    const dow = dateObj.getDay();
    const isWeekend = dow === 0 || dow === 6;

    if (!isWeekend) {
      // Shown so the full month is visible, but not a pickable option —
      // we only run weekend parties.
      const span = document.createElement('span');
      span.textContent = String(d);
      span.style.cssText = 'padding:8px 2px;text-align:center;font-size:12.5px;color:var(--ink-soft);opacity:.35;';
      el.appendChild(span);
      continue;
    }

    const dateIso = isoDate(state.viewYear, state.viewMonth, d);
    const isPast = dateObj < todayD;
    const isBooked = isDayFullyBooked(dateIso);
    const isSelected = state.selectedDay === d;
    const bookable = !isPast && !isBooked;
    let bg = '#fff', border = '1.5px solid var(--line)', color = 'var(--ink)', cursor = 'pointer', opacity = '1';
    if (isPast) { bg = 'var(--cream)'; color = 'var(--ink-soft)'; cursor = 'default'; opacity = '.5'; }
    if (isBooked) { bg = 'var(--cream2)'; color = 'var(--ink-soft)'; cursor = 'not-allowed'; opacity = '.7'; }
    if (isSelected) { bg = 'var(--sage)'; border = '1.5px solid var(--sage)'; color = '#fff'; opacity = '1'; }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.disabled = !bookable;
    btn.setAttribute('aria-pressed', String(isSelected));
    btn.setAttribute('aria-label', `${weekdayNames[dow]} ${monthNames[state.viewMonth]} ${d}`);
    btn.style.cssText = `padding:8px 2px;border-radius:9px;font-size:13px;font-weight:700;background:${bg};border:${border};color:${color};cursor:${cursor};opacity:${opacity};line-height:1.3;`;
    btn.textContent = String(d);
    btn.addEventListener('click', () => pickDay(d, isPast, isBooked));
    el.appendChild(btn);
  }
}

function renderTimeSlots() {
  const headingEl = document.getElementById('time-heading');
  headingEl.textContent = state.selectedDay == null ? 'Select a date first' : `Available times — ${monthNames[state.viewMonth]} ${state.selectedDay}`;
  const el = document.getElementById('time-slots');
  el.innerHTML = '';
  const dateIso = state.selectedDay != null ? isoDate(state.viewYear, state.viewMonth, state.selectedDay) : null;
  timeSlotLabels.forEach((label) => {
    const noDaySelected = state.selectedDay == null;
    const taken = dateIso ? isSlotBooked(dateIso, label) : false;
    const disabled = noDaySelected || taken;
    const isSelected = state.selectedTime === label;
    let bg = '#fff', border = '1.5px solid var(--line)', color = 'var(--ink)', cursor = 'pointer', opacity = '1';
    if (disabled) { bg = 'var(--cream2)'; color = 'var(--ink-soft)'; cursor = 'not-allowed'; opacity = '.6'; }
    if (isSelected) { bg = 'var(--sage)'; border = '1.5px solid var(--sage)'; color = '#fff'; opacity = '1'; }
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.disabled = disabled;
    btn.style.cssText = `padding:9px 8px;border-radius:9px;font-size:12.5px;font-weight:600;background:${bg};border:${border};color:${color};cursor:${cursor};opacity:${opacity};`;
    btn.textContent = taken ? label + ' (Booked)' : label;
    btn.addEventListener('click', () => pickTime(label, disabled));
    el.appendChild(btn);
  });
}

function idToLabel(id) {
  const a = addonDefs.find((x) => x.id === id);
  return a ? a.label : id;
}

function renderSelectionSummary() {
  const el = document.getElementById('selection-summary');
  const includedIds = packageIncludedAddons[state.selectedPackage] || [];
  const selectedAddonIds = Object.keys(state.selectedAddons).filter((k) => state.selectedAddons[k]);
  const extraAddonLabels = selectedAddonIds.filter((id) => !includedIds.includes(id)).map(idToLabel);
  const includedAddonLabels = includedIds.map(idToLabel);
  const hasSelection = !!(state.selectedPackage || selectedAddonIds.length || includedIds.length || state.selectedDay != null);

  const rows = [];
  if (state.selectedPackage) {
    const pkg = packages.find((p) => p.name === state.selectedPackage);
    rows.push({ label: 'Package', value: pkg ? `${pkg.name} — ${pkg.price}` : state.selectedPackage });
  }
  if (state.selectedDay != null) {
    rows.push({ label: 'Date & Time', value: `${monthNames[state.viewMonth]} ${state.selectedDay}${state.selectedTime ? ', ' + state.selectedTime : ' (time not picked yet)'}` });
  }
  if (includedAddonLabels.length) rows.push({ label: 'Included Add-Ons', value: includedAddonLabels.join(', ') });
  if (extraAddonLabels.length) rows.push({ label: 'Extra Add-Ons', value: extraAddonLabels.join(', ') });

  if (!hasSelection) {
    el.innerHTML = `<div class="card" style="padding:20px 24px;background:var(--cream2);border:none;"><span style="font-size:13.5px;color:var(--ink-soft);">No package or add-ons picked yet.</span></div>`;
    return;
  }
  el.innerHTML = `<div class="card" style="padding:22px 24px;background:var(--cream2);border:none;display:flex;flex-direction:column;gap:14px;min-width:0;box-sizing:border-box;">
    ${rows.map((row) => `
      <div style="display:flex;flex-direction:column;gap:3px;min-width:0;">
        <span style="font-size:11.5px;font-weight:800;color:var(--sage-dark);text-transform:uppercase;letter-spacing:.05em;">${escapeHtml(row.label)}</span>
        <span style="font-size:14px;color:var(--ink);line-height:1.5;overflow-wrap:break-word;">${escapeHtml(row.value)}</span>
      </div>`).join('')}
  </div>`;
}

function syncHiddenFields() {
  const includedIds = packageIncludedAddons[state.selectedPackage] || [];
  const selectedAddonIds = Object.keys(state.selectedAddons).filter((k) => state.selectedAddons[k]);
  const extraAddonLabels = selectedAddonIds.filter((id) => !includedIds.includes(id)).map(idToLabel);
  const includedAddonLabels = includedIds.map(idToLabel);
  const addonsLabel = [
    includedAddonLabels.length ? 'Included with package: ' + includedAddonLabels.join(', ') : '',
    extraAddonLabels.length ? 'Extra add-ons requested: ' + extraAddonLabels.join(', ') : '',
  ].filter(Boolean).join(' | ');
  const pkg = packages.find((p) => p.name === state.selectedPackage);
  const pkgLabel = pkg ? `${pkg.name} — ${pkg.price}` : (state.selectedPackage || '');

  document.getElementById('bk-package').value = pkgLabel;
  document.getElementById('bk-addons').value = addonsLabel;
  document.getElementById('bk-date').value = state.selectedDay != null ? `${monthNames[state.viewMonth]} ${state.selectedDay}, ${state.viewYear}` : '';
  document.getElementById('bk-date-iso').value = state.selectedDay != null ? isoDate(state.viewYear, state.viewMonth, state.selectedDay) : '';
  document.getElementById('bk-time').value = state.selectedTime || '';

  // Event Type: auto-filled from the package category the visitor already
  // chose in Step 2, so we're not asking the same thing twice. Only the
  // visible auto-label updates on every render; once they click "Change"
  // they're in charge of the real <select> and we leave it alone.
  if (!eventTypeManualOverride) {
    const autoType = categoryToEventType[state.activeCategory] || '';
    document.getElementById('bk-type').value = autoType;
    document.getElementById('bk-type-auto-label').textContent = autoType || 'Select a package above';
  }
}

// Everything required before a visitor is allowed to tick "I agree" / submit:
// contact details, event type, and a chosen date + time. (Package/add-ons are
// optional in principle since Sprout — venue hire only — is pre-selected.)
function missingRequiredFields() {
  const val = (id) => {
    const el = document.getElementById(id);
    return el ? el.value.trim() : '';
  };
  const missing = [];
  if (!val('bk-name')) missing.push('Full Name');
  if (!val('bk-email')) missing.push('Email');
  if (!val('bk-phone')) missing.push('Phone Number');
  if (!val('bk-type')) missing.push('Event Type');
  if (!val('bk-theme')) missing.push('Theme');
  if (!val('bk-age')) missing.push('Birthday Age');
  if (state.selectedDay == null || !state.selectedTime) missing.push('a date & time');
  return missing;
}

function requiredFieldsFilled() {
  return missingRequiredFields().length === 0;
}

function renderSubmitState() {
  const termsEl = document.getElementById('bk-terms');
  const termsLabel = document.getElementById('bk-terms-label');
  const hintEl = document.getElementById('bk-terms-hint');
  const missing = missingRequiredFields();
  const fieldsOk = missing.length === 0;

  // Lock the terms checkbox until the required fields above are filled in.
  // If it was already checked and a required field gets cleared again,
  // un-check it too so a stale "agreed" state can't slip through.
  termsEl.disabled = !fieldsOk;
  termsLabel.style.cursor = fieldsOk ? 'pointer' : 'not-allowed';
  termsLabel.style.opacity = fieldsOk ? '1' : '.55';
  if (!fieldsOk && termsEl.checked) {
    termsEl.checked = false;
    state.termsAccepted = false;
  }
  hintEl.textContent = fieldsOk ? '' : `Please fill in: ${missing.join(', ')} before you can agree and submit.`;

  const btn = document.getElementById('bk-submit');
  const noteEl = document.getElementById('bk-submit-note');
  const msgEl = document.getElementById('bk-submitted-msg');

  if (state.submitted) {
    // Once a booking request has actually gone through, swap the button and
    // the "here's what happens when you click submit" note out for a single
    // clear confirmation — leaving both visible after submitting just reads
    // as cluttered and makes it look like nothing happened.
    btn.style.display = 'none';
    noteEl.style.display = 'none';
    msgEl.innerHTML = `<div style="background:var(--cream2);border-radius:14px;padding:18px 20px;color:var(--sage-dark);font-weight:700;font-size:15px;line-height:1.5;">✓ Thanks — your request is in! Check your inbox for a confirmation email, and we'll be in touch shortly with a quote.</div>`;
    return;
  }

  btn.style.display = '';
  noteEl.style.display = '';
  const canSubmit = fieldsOk && state.termsAccepted && !state.submitting;
  btn.disabled = !canSubmit;
  btn.textContent = state.submitting ? 'Submitting…' : 'Submit Booking Request';

  if (state.submitError) {
    msgEl.innerHTML = `<span style="color:#b34747;font-weight:700;">${escapeHtml(state.submitError)}</span>`;
  } else {
    msgEl.innerHTML = '';
  }
}

// ---- Supabase wiring ----

async function fetchBookedSlots() {
  try {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/get_booked_slots`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        // Publishable keys are not JWTs: send only on apikey, never as a Bearer token
        // (Supabase rejects "Authorization: Bearer sb_publishable_..." with Invalid JWT).
        'apikey': SUPABASE_KEY,
      },
      body: JSON.stringify({}),
    });
    if (!res.ok) throw new Error('Failed to load booked slots: ' + res.status);
    const data = await res.json();
    state.bookedSlots = Array.isArray(data) ? data : [];
  } catch (err) {
    // If this fails (offline, etc.) we fall back to showing everything as available
    // rather than blocking the whole page — booking still goes through the insert,
    // and we re-check availability server-side isn't enforced here, so this is best-effort.
    console.warn('Could not load booked slots', err);
    state.bookedSlots = [];
  }
  render();
}

async function submitBooking(fields) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/bookings`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      // Publishable keys are not JWTs: send only on apikey, never as a Bearer token
      // (Supabase rejects "Authorization: Bearer sb_publishable_..." with Invalid JWT).
      'apikey': SUPABASE_KEY,
      'Prefer': 'return=minimal',
    },
    body: JSON.stringify(fields),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error('Booking insert failed: ' + res.status + ' ' + text);
  }
}

// Calls the send-booking-confirmation Edge Function, which emails both the
// client and the admin inbox. Deliberately fire-and-forget from the caller's
// point of view: a slow or failed email send should never block the visitor
// or make a successfully-saved booking look like it failed.
async function sendBookingConfirmationEmails(fields) {
  try {
    await fetch(`${SUPABASE_URL}/functions/v1/send-booking-confirmation`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': SUPABASE_KEY,
        'Authorization': 'Bearer ' + SUPABASE_KEY,
      },
      body: JSON.stringify(fields),
    });
  } catch (err) {
    // Swallow: the booking itself already succeeded. Not being able to
    // reach the email function is logged for debugging only.
    console.error('Confirmation email request failed:', err);
  }
}

// Off-Site Decor inquiries are a separate table entirely (see
// offsite_decor_inquiries migration) — no calendar date/time slot, no
// package or add-ons, since this doesn't touch venue availability at all.
async function submitOffsiteInquiry(fields) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1/offsite_decor_inquiries`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'apikey': SUPABASE_KEY,
      'Prefer': 'return=minimal',
    },
    body: JSON.stringify(fields),
  });
  if (!res.ok) {
    const text = await res.text().catch(() => '');
    throw new Error('Off-site decor inquiry insert failed: ' + res.status + ' ' + text);
  }
}

async function sendOffsiteInquiryEmails(fields) {
  try {
    await fetch(`${SUPABASE_URL}/functions/v1/send-offsite-decor-confirmation`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'apikey': SUPABASE_KEY,
        'Authorization': 'Bearer ' + SUPABASE_KEY,
      },
      body: JSON.stringify(fields),
    });
  } catch (err) {
    console.error('Off-site decor confirmation email request failed:', err);
  }
}

function initEvents() {
  document.getElementById('cal-prev').addEventListener('click', prevMonth);
  document.getElementById('cal-next').addEventListener('click', nextMonth);

  // "Change" swaps the auto-filled Event Type display for the real dropdown,
  // for the rare booking that isn't a Kids Birthday / Bridal / Baby Shower.
  document.getElementById('bk-type-change').addEventListener('click', () => {
    eventTypeManualOverride = true;
    document.getElementById('bk-type-auto').style.display = 'none';
    const select = document.getElementById('bk-type');
    select.style.display = '';
    select.focus();
    renderSubmitState();
  });
  document.getElementById('bk-terms').addEventListener('change', (e) => {
    // Ignore attempts to check it while required fields are still missing
    // (renderSubmitState also force-unchecks it, but guard here too in case
    // the browser lets the click through before the next render).
    if (!requiredFieldsFilled()) { e.target.checked = false; return; }
    state.termsAccepted = !!e.target.checked;
    renderSubmitState();
  });

  // Re-check whether the terms box / submit button should unlock every time
  // a required detail field changes, so the gating stays live as the visitor
  // fills in the form (not just when they tick terms or pick a date/time).
  ['bk-name', 'bk-email', 'bk-phone', 'bk-type', 'bk-theme', 'bk-age'].forEach((id) => {
    const el = document.getElementById(id);
    el.addEventListener('input', renderSubmitState);
    el.addEventListener('change', renderSubmitState);
  });

  document.getElementById('booking-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (!state.termsAccepted || state.submitting) return;

    const form = e.target;
    const val = (id) => {
      const el = form.querySelector('#' + id);
      return el ? el.value.trim() : '';
    };
    const name = val('bk-name');
    const email = val('bk-email');
    const phone = val('bk-phone');
    const type = val('bk-type');
    const theme = val('bk-theme');
    const birthdayAge = val('bk-age');
    const guestsKids = val('bk-guests-kids');
    const guestsAdults = val('bk-guests-adults');
    const date = val('bk-date');
    const dateIso = val('bk-date-iso');
    const time = val('bk-time');
    const pkg = val('bk-package');
    const addons = val('bk-addons');
    const notes = val('bk-notes');

    if (!dateIso || !time) {
      state.submitError = 'Please pick a date and time slot before submitting.';
      renderSubmitState();
      return;
    }

    state.submitting = true;
    state.submitError = '';
    renderSubmitState();

    try {
      await submitBooking({
        booking_date: dateIso,
        time_slot: time,
        status: 'pending',
        full_name: name,
        email: email,
        phone: phone,
        event_type: type || null,
        theme: theme || null,
        birthday_age: birthdayAge || null,
        guests_kids: guestsKids ? parseInt(guestsKids, 10) : null,
        guests_adults: guestsAdults ? parseInt(guestsAdults, 10) : null,
        package_label: pkg || null,
        addons_label: addons || null,
        notes: notes || null,
      });

      // Fire-and-forget: ask the confirmation-email function to notify both
      // the client and the admin inbox. This never blocks or fails the
      // booking itself — the row is already saved above regardless of
      // whether the email send succeeds.
      sendBookingConfirmationEmails({
        name, email, phone, type, theme, birthdayAge, guestsKids, guestsAdults, date, time, pkg, addons, notes,
      });

      state.submitting = false;
      state.submitted = true;
      // Re-fetch booked slots so the just-booked slot shows as taken right away
      await fetchBookedSlots();
      renderSubmitState();
    } catch (err) {
      console.error(err);
      state.submitting = false;
      state.submitError = "Sorry, something went wrong saving your request — please email us directly at hometurfeventsdbn@gmail.com so we don't miss it.";
      renderSubmitState();
    }
  });

  // Off-Site Decor inquiry form: entirely independent of the venue booking
  // form above — its own submitting/error state kept as local variables
  // rather than on `state`, since the two forms can be interacted with
  // independently and shouldn't share a "submitting" flag.
  let offsiteSubmitting = false;
  document.getElementById('offsite-decor-form').addEventListener('submit', async (e) => {
    e.preventDefault();
    if (offsiteSubmitting) return;

    const form = e.target;
    const val = (id) => {
      const el = form.querySelector('#' + id);
      return el ? el.value.trim() : '';
    };
    const name = val('od-name');
    const email = val('od-email');
    const phone = val('od-phone');
    const date = val('od-date');
    const tier = val('od-tier');
    const location = val('od-location');
    const theme = val('od-theme');
    const notes = val('od-notes');

    const errEl = document.getElementById('offsite-submit-error');
    const btn = document.getElementById('offsite-submit');

    if (!name || !email || !phone || !location || !tier) {
      errEl.textContent = 'Please fill in your name, email, phone, location, and tier before sending.';
      return;
    }

    offsiteSubmitting = true;
    errEl.textContent = '';
    btn.disabled = true;
    btn.textContent = 'Sending…';

    try {
      await submitOffsiteInquiry({
        full_name: name,
        email: email,
        phone: phone,
        event_date: date || null,
        tier_label: tier || null,
        location: location,
        theme: theme || null,
        notes: notes || null,
      });

      sendOffsiteInquiryEmails({ name, email, phone, date, tier, location, theme, notes });

      form.style.display = 'none';
      const successEl = document.getElementById('offsite-form-success');
      successEl.style.display = '';
      successEl.innerHTML =
        '<div style="background:var(--cream2);border-radius:14px;padding:18px 20px;color:var(--sage-dark);font-weight:700;font-size:15px;line-height:1.5;">✓ Thanks — your inquiry is in! Check your inbox for a confirmation email, and we\'ll follow up with availability and a quote.</div>';
      // The off-site form can be scrolled quite far down by the time someone
      // hits Send, so without this the confirmation appears off-screen and
      // it can look like nothing happened.
      successEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
    } catch (err) {
      console.error(err);
      offsiteSubmitting = false;
      btn.disabled = false;
      btn.textContent = 'Send Inquiry';
      errEl.textContent = "Sorry, something went wrong sending your inquiry — please email us directly at hometurfeventsdbn@gmail.com so we don't miss it.";
    }
  });
}

function renderGallery() {
  const grid = document.getElementById('gallery-grid');
  if (!grid) return;
  const photos = activeGalleryFilter === 'All'
    ? galleryPhotos
    : galleryPhotos.filter((p) => p.categories.includes(activeGalleryFilter));

  grid.scrollLeft = 0;

  if (photos.length === 0) {
    grid.style.display = 'block';
    grid.innerHTML = '<p style="text-align:center;color:var(--ink-soft);font-size:14px;margin:0;">No photos in this category yet — check back soon!</p>';
    return;
  }

  grid.style.display = 'flex';
  grid.innerHTML = photos.map((p) => `
    <div class="gallery-item">
      <img src="${escapeHtml(p.src)}" alt="${escapeHtml(p.alt)}" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block;">
    </div>
  `).join('');
}

function initGalleryFilters() {
  const container = document.getElementById('gallery-chips');
  if (!container) return;
  container.querySelectorAll('.chip').forEach((chip) => {
    chip.addEventListener('click', () => {
      activeGalleryFilter = chip.dataset.filter;
      container.querySelectorAll('.chip').forEach((c) => c.classList.toggle('active', c === chip));
      renderGallery();
    });
  });

  const grid = document.getElementById('gallery-grid');
  const prevBtn = document.getElementById('gallery-prev');
  const nextBtn = document.getElementById('gallery-next');
  if (grid && prevBtn && nextBtn) {
    const scrollByAmount = () => {
      const item = grid.querySelector('.gallery-item');
      return item ? item.getBoundingClientRect().width + 18 : 258;
    };
    prevBtn.addEventListener('click', () => grid.scrollBy({ left: -scrollByAmount(), behavior: 'smooth' }));
    nextBtn.addEventListener('click', () => grid.scrollBy({ left: scrollByAmount(), behavior: 'smooth' }));
  }
}

document.addEventListener('DOMContentLoaded', () => {
  initEvents();
  render();
  fetchBookedSlots();
  initGalleryFilters();
  renderGallery();
});
