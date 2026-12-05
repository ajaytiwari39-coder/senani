// -------------------------------------------------------------
// Official Banquet Price List - Hotel Pleasant View (Senani)
// -------------------------------------------------------------

export interface VenueOption {
    id: string;
    name: string;
    floor: string;
    price: number;
    capacityType: 'single' | 'mandap';
}

export const VENUE_OPTIONS: VenueOption[] = [
    { id: 'swarnmahal', name: 'Swarnmahal (-1)', floor: 'Basement (-1)', price: 40000, capacityType: 'single' },
    { id: 'swarnim', name: 'Swarnim (G)', floor: 'Ground Floor (G)', price: 45000, capacityType: 'single' },
    { id: 'swadhistam', name: 'Swadhistam (1)', floor: '1st Floor (1)', price: 35000, capacityType: 'single' },
    { id: 'lawn', name: 'Lawn (Only Lawn)', floor: 'Open Outdoor', price: 60000, capacityType: 'single' },
    { id: 'lawn_decor', name: 'Lawn (With Decoration)', floor: 'Open Outdoor + Full Decor', price: 130000, capacityType: 'single' },
    { id: 'pisces', name: 'Pisces Rooftop', floor: 'Rooftop Terrace', price: 45000, capacityType: 'single' },
    { id: 'mandap', name: 'Mandap Hall', floor: 'Ritual Area', price: 8000, capacityType: 'mandap' },
];

export const VENUE_RATES: Record<string, number> = Object.fromEntries(
    VENUE_OPTIONS.map((v) => [v.id, v.price])
);

export const VENUE_LABELS: Record<string, string> = Object.fromEntries(
    VENUE_OPTIONS.map((v) => [v.id, v.name])
);

// Only Engagement Bundled Packages (Hall + Decoration + DJ Setup)
export const ENGAGEMENT_PACKAGE_RATES = {
    none: 0,
    swarnim: 55000,     // Swarnim Hall with decoration + DJ setup
    swarnmahal: 60000,  // Swarnmahal Hall with decoration + DJ setup
} as const;

// Decor & Premium Packages
export const DECOR_PACKAGE_RATES = {
    none: 0,
    standard: 30000, // Standard Event Decor
    wedding: 45000,  // Wedding decoration with Walkway + Side gardening + Dual DJ + Mandap decoration
    grand: 70000,    // Light + Tent + Flower decoration + Theme stage + Speaker setup + Fooding decoration
} as const;

// Decoration & AV Setup Add-ons
export const AV_RATES = {
    soundMic: 10000,
    projector: 8000,
    ledWall: 16000,
} as const;

// Fooding & Room Rates
export const FOODING_RATES = {
    engagementBreakfast: 340, // per pax (as per old menu)
    regularBreakfast: 350,    // per pax
    bainaBox: 350,            // per pentagon box
    hiTea: 200,               // per pax
    mandapServing: 60,        // per serving / pax
    roomPerNight: 2500,       // per room
} as const;

// Base Fooding Tiers
export const BASE_MENU_TIERS = [599, 799, 999] as const;

// Meeting Setup Menu Rate Conversion:
// 599 -> 899, 799 -> 1099, 999 -> 1299
export function getEffectiveMenuRate(menuRateTier: number, isMeetingSetup: boolean): number {
    const base = Number(menuRateTier) || 0;
    if (!base) return 0;
    if (!isMeetingSetup) return base;

    if (base === 599 || base === 499) return 899;
    if (base === 799) return 1099;
    if (base === 999 || base === 1199) return 1299;
    return base;
}

// Capacity & Minimum Guaranteed Pax Rules
export const PAX_LIMITS = {
    mandap: { min: 15, max: 30 },
    single: { min: 80, max: 180 },
    double: { min: 180, max: 500 },
} as const;

// Below minimum pax hall extra charge (only for meeting, 6 hr)
export const MEETING_BELOW_MIN_SURCHARGE = {
    mandap: 5000,
    banquet: 20000,
} as const;

// Discount Authorization Ceilings (% used only for internal calculation; always display ₹ amount)
export const DISCOUNT_LIMIT_PERCENTS = {
    manager: 5,
    gm: 7,
    harshit: 10,
} as const;
