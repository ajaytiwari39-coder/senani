<script setup lang="ts">
import { ref, computed, watch, nextTick } from 'vue';
import {
    X,
    CheckCircle2,
    Calendar,
    Clock,
    User,
    Phone,
    MapPin,
    Mail,
    BedDouble,
    Sparkles,
    Receipt,
    Percent,
    ShieldCheck,
    Printer,
    Download,
    Loader2,
    Send,
    ArrowRight,
    ArrowLeft,
    Sliders,
    Building2,
    ChevronRight,
    Award,
    Check,
    AlertTriangle,
    Utensils,
    Music,
    Tv,
    Mic,
    Volume2,
    Camera,
    Info,
    Layers,
    Gift,
    Coffee,
    Lock,
    Unlock,
    Share2,
    Copy,
    ExternalLink,
    QrCode,
    FileText,
    History,
    Trash2,
    ShieldAlert,
    Users,
    MessageCircle,
    Tag,
    Hash,
    Plus,
    PlusCircle
} from '@lucide/vue';
import {
    renderSlimBarcode,
    generateBarcodeDataUrl,
    generateDigitalSignature,
    generateQrCodeDataUrl,
    diffInquiryChanges,
    type BanquetAuditEntry
} from './auditTrail';
import { printElement, downloadElementAsPdf } from './printService';
import { generateBanquetVoucherVectorPdf } from './vectorPdfGenerator';
import { buildGuestPortalUrl } from './guestShare';
import {
    VENUE_OPTIONS as venueOptions,
    ENGAGEMENT_PACKAGE_RATES as engagementPackageRates,
    DECOR_PACKAGE_RATES as decorPackageRates,
    AV_RATES,
    FOODING_RATES,
    BASE_MENU_TIERS,
    getEffectiveMenuRate,
    PAX_LIMITS,
    MEETING_BELOW_MIN_SURCHARGE,
    DISCOUNT_LIMIT_PERCENTS,
} from './pricing';
import { getMenuCatalog, type MenuCatalogTier } from './menuCatalog';
export type { MenuCatalogTier };

export interface PaymentInstallment {
    id: string;
    amount: number;
    paymentMode: 'Cash' | 'UPI / QR' | 'Card' | 'Bank Transfer';
    paymentDate: string;
    timestamp: string;
    note?: string;
    recordedBy?: string;
}

export interface BanquetInquiry {
    id?: string;
    voucherNo: string;
    inquiryDate: string;
    // Step 1: Reception
    guestName: string;
    phonePrimary: string;
    phoneSecondary: string;
    address: string;
    email: string;
    functionDateFrom: string;
    functionDateTo: string;
    timeFrom: string;
    timeTo: string;
    eventType: string;
    // Step 2: Manager (Venues & Setup)
    paxGuaranteed: number;
    selectedVenues: string[];
    isEngagementPackage: boolean;
    engagementPackageType: 'none' | 'swarnim' | 'swarnmahal';
    isMeetingSetup: boolean;
    menuRateTier: 0 | 599 | 799 | 999 | 499 | 1199;
    effectiveMenuRate: number;
    menuRate?: number;
    menuTitle: string;
    isQuotationMode?: boolean;
    selectedMenuCatalogItems: string[];
    // Additional Fooding
    engagementBreakfastPax: number;
    regularBreakfastPax: number;
    bainaBoxes: number;
    hiTeaPax?: number;
    mandapServingsPax: number;
    // Rooms
    roomsNeeded: number;
    roomArrival: string;
    roomDeparture: string;
    roomRate: number;
    // Decor & AV
    decorPackageType: 'none' | 'standard' | 'wedding' | 'grand';
    soundMicSetup: boolean;
    projectorSetup: boolean;
    ledWallSetup: boolean;
    packageIncludes: string[];
    selfArrangements: string[];
    additionalHallCharges: number;
    additionalDecorCharges: number;
    specialArrangements: string;
    // Step 3: Approval & Discount
    discountPercent: number;
    discountRupees: number;
    discountInputMode: 'percent' | 'amount';
    approverRole: 'manager' | 'gm' | 'harshit' | 'md';
    amountPaid: number;
    paymentMode: 'Cash' | 'UPI / QR' | 'Card' | 'Bank Transfer';
    paymentDate: string;
    paymentInstallments?: PaymentInstallment[];
    subtotalAmount?: number;
    taxAmount?: number;
    totalGrossAmount?: number;
    balanceDue?: number;
    status: 'draft_reception' | 'pending_manager' | 'pending_md' | 'approved_md';
    mdApprovedAt?: string;
    mdRemarks?: string;
    // Locking, Digital Signature & Audit Trail
    isLocked?: boolean;
    lockedAt?: string;
    lockedBy?: string;
    unlockedAt?: string;
    unlockedBy?: string;
    digitalSignature?: string;
    barcodeValue?: string;
    auditLog?: BanquetAuditEntry[];
}

const props = withDefaults(
    defineProps<{
        show: boolean;
        initialInquiry?: BanquetInquiry | null;
        suggestedVoucherNo?: string;
        defaultStep?: number;
        openPrintPreview?: boolean;
        userRole?: 'reception' | 'manager' | 'md' | 'superadmin';
    }>(),
    {
        show: false,
        initialInquiry: null,
        suggestedVoucherNo: '1',
        defaultStep: 1,
        openPrintPreview: false,
        userRole: 'superadmin',
    }
);

const emit = defineEmits<{
    (e: 'close'): void;
    (e: 'save', inquiry: BanquetInquiry): void;
    (e: 'delete', inquiry: BanquetInquiry): void;
}>();

// Role-Aware Stepper Permission Bounds
const maxAllowedStep = computed(() => {
    if (props.userRole === 'reception') return 1;
    return 3; // Manager, MD, and Super Admin can all access up to Step 3!
});

const visibleSteps = computed(() => {
    if (props.userRole === 'reception') {
        return [
            { num: 1, title: 'Step 1: Reception Desk Intake', short: 'Reception Intake' }
        ];
    }
    if (props.userRole === 'manager') {
        return [
            { num: 1, title: 'Step 1: Reception Intake', short: 'Reception' },
            { num: 2, title: 'Step 2: Banquet Costing & Catalog', short: 'Manager Costing' },
            { num: 3, title: 'Step 3: Final Booking & Advance Log', short: 'Final Booking' }
        ];
    }
    return [
        { num: 1, title: 'Step 1: Reception Desk Intake', short: 'Reception' },
        { num: 2, title: 'Step 2: Banquet Costing & Catalog', short: 'Costing' },
        { num: 3, title: 'Step 3: MD / Super Admin Sign-off & Seal', short: 'MD / Admin Seal' }
    ];
});

// Wizard active step: strictly clamped to role authorization ceiling
const currentStep = ref(Math.min(props.defaultStep || 1, maxAllowedStep.value));
const showPrintPreview = ref(props.openPrintPreview || false);
const activeMenuPreviewTier = ref<599 | 799 | 999>(799);

watch(
    () => props.openPrintPreview,
    (val) => {
        if (val) showPrintPreview.value = true;
    },
    { immediate: true }
);

const createBlankInquiry = (suggestedVoucher?: string): BanquetInquiry => ({
    voucherNo: suggestedVoucher || props.suggestedVoucherNo || '1',
    inquiryDate: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
    guestName: '',
    phonePrimary: '',
    phoneSecondary: '',
    address: '',
    email: '',
    functionDateFrom: '',
    functionDateTo: '',
    timeFrom: '',
    timeTo: '',
    eventType: '',
    paxGuaranteed: 0,
    selectedVenues: [],
    isEngagementPackage: false,
    engagementPackageType: 'none',
    isMeetingSetup: false,
    menuRateTier: 0,
    effectiveMenuRate: 0,
    menuTitle: '',
    isQuotationMode: false,
    selectedMenuCatalogItems: [],
    engagementBreakfastPax: 0,
    regularBreakfastPax: 0,
    bainaBoxes: 0,
    hiTeaPax: 0,
    mandapServingsPax: 0,
    roomsNeeded: 0,
    roomArrival: '',
    roomDeparture: '',
    roomRate: 2500,
    decorPackageType: 'none',
    soundMicSetup: false,
    projectorSetup: false,
    ledWallSetup: false,
    packageIncludes: [],
    selfArrangements: [],
    additionalHallCharges: 0,
    additionalDecorCharges: 0,
    specialArrangements: '',
    discountPercent: 0,
    discountRupees: 0,
    discountInputMode: 'amount',
    approverRole: 'manager',
    amountPaid: 0,
    paymentMode: 'Cash',
    paymentDate: new Date().toLocaleDateString('en-GB'),
    paymentInstallments: [],
    status: 'draft_reception',
    mdApprovedAt: undefined,
    mdRemarks: '',
    isLocked: false,
    lockedAt: undefined,
    lockedBy: undefined,
    auditLog: [],
});

const form = ref<BanquetInquiry>(createBlankInquiry());

const isBookingFinalized = computed(() => {
    return form.value.status === 'approved_md' || form.value.isLocked === true;
});

// Watch for incoming edits
watch(
    () => props.initialInquiry,
    (val) => {
        if (val) {
            form.value = JSON.parse(JSON.stringify(val));
            if (form.value.isLocked === undefined) form.value.isLocked = false;
            if (form.value.isQuotationMode === undefined) form.value.isQuotationMode = false;
            if (!form.value.selectedMenuCatalogItems) form.value.selectedMenuCatalogItems = [];
            if (!form.value.auditLog) form.value.auditLog = [];
            if (!form.value.inquiryDate) {
                form.value.inquiryDate = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
            }
            if (!form.value.paymentInstallments || !Array.isArray(form.value.paymentInstallments)) {
                form.value.paymentInstallments = [];
                if (form.value.amountPaid && form.value.amountPaid > 0) {
                    form.value.paymentInstallments.push({
                        id: 'inst-' + Date.now(),
                        amount: Number(form.value.amountPaid),
                        paymentMode: form.value.paymentMode || 'Cash',
                        paymentDate: form.value.paymentDate || form.value.inquiryDate,
                        timestamp: (form.value.paymentDate || form.value.inquiryDate) + ' (Advance Deposit)',
                        note: 'Initial advance payment',
                        recordedBy: 'Reception / Manager'
                    });
                }
            }
            sanitizeCatalogSelections();
            updateBarcodeAndQr();
        } else {
            form.value = createBlankInquiry(props.suggestedVoucherNo);
        }
    },
    { immediate: true }
);

watch(
    () => props.show,
    (open) => {
        if (open) {
            if (!props.initialInquiry) {
                form.value = createBlankInquiry(props.suggestedVoucherNo);
            }
            sanitizeCatalogSelections();
            updateBarcodeAndQr();
        }
    }
);

watch(
    () => form.value.voucherNo,
    () => {
        updateBarcodeAndQr();
    }
);

watch(
    [() => props.defaultStep, () => props.userRole, () => props.show],
    ([newStep]) => {
        const allowed = maxAllowedStep.value;
        const target = typeof newStep === 'number' && newStep > 0 ? newStep : 1;
        currentStep.value = Math.min(target, allowed);
    },
    { immediate: true }
);

// -------------------------------------------------------------
// Meeting Setup Menu Conversion Logic
// 599 -> 899
// 799 -> 1099
// 999 -> 1299
// -------------------------------------------------------------
const effectiveMenuRate = computed(() => {
    return getEffectiveMenuRate(Number(form.value.menuRateTier) || 0, !!form.value.isMeetingSetup);
});

// Keep effective menu rate synced in form
watch(effectiveMenuRate, (rate) => {
    form.value.effectiveMenuRate = rate;
});

// -------------------------------------------------------------
// Capacity & Minimum Guaranteed Pax Rules:
// - Mandap hall: 15 to 30 pax
// - Single hall: 80 to 180 pax
// - Double hall: 180 to 500 pax
// - Meeting Surcharge below minimum:
//   ₹20,000 for Banquet hall, ₹5,000 for Mandap hall (6 hr)
// -------------------------------------------------------------
const paxRules = computed(() => {
    const venues = form.value.selectedVenues || [];
    const isMandapOnly = venues.length === 1 && venues.includes('mandap');
    const isDoubleHall = venues.filter(v => v !== 'mandap').length >= 2;
    const isSingleHall = venues.filter(v => v !== 'mandap').length === 1;

    let minPax: number = PAX_LIMITS.single.min;
    let maxPax: number = PAX_LIMITS.single.max;
    let label = venues.length === 0 ? 'No Venue Selected' : 'Single Hall';

    if (isMandapOnly) {
        minPax = PAX_LIMITS.mandap.min;
        maxPax = PAX_LIMITS.mandap.max;
        label = 'Mandap Hall';
    } else if (isDoubleHall) {
        minPax = PAX_LIMITS.double.min;
        maxPax = PAX_LIMITS.double.max;
        label = 'Double / Multi Hall';
    } else if (isSingleHall) {
        minPax = PAX_LIMITS.single.min;
        maxPax = PAX_LIMITS.single.max;
        label = 'Single Hall';
    }

    const currentPax = Number(form.value.paxGuaranteed) || 0;
    const isBelowMin = venues.length > 0 && currentPax > 0 && currentPax < minPax;
    const isAboveMax = venues.length > 0 && currentPax > maxPax;

    // Meeting Surcharge calculation
    let meetingSurcharge = 0;
    if (form.value.isMeetingSetup && isBelowMin) {
        meetingSurcharge = isMandapOnly ? MEETING_BELOW_MIN_SURCHARGE.mandap : MEETING_BELOW_MIN_SURCHARGE.banquet;
    }

    return {
        minPax,
        maxPax,
        label,
        currentPax,
        isBelowMin,
        isAboveMax,
        meetingSurcharge,
    };
});

// -------------------------------------------------------------
// Financial Cost Breakdown Engine
// -------------------------------------------------------------
// 1. Food Base Cost (Pax * Effective Rate)
const foodTotal = computed(() => {
    return (Number(form.value.paxGuaranteed) || 0) * effectiveMenuRate.value;
});

// 2. Extra Fooding Items
const extraFoodingTotal = computed(() => {
    const engBf = (Number(form.value.engagementBreakfastPax) || 0) * FOODING_RATES.engagementBreakfast;
    const regBf = (Number(form.value.regularBreakfastPax) || 0) * FOODING_RATES.regularBreakfast;
    const baina = (Number(form.value.bainaBoxes) || 0) * FOODING_RATES.bainaBox;
    const hiTea = (Number(form.value.hiTeaPax) || 0) * FOODING_RATES.hiTea;
    const mandapServ = (Number(form.value.mandapServingsPax) || 0) * FOODING_RATES.mandapServing;
    return engBf + regBf + baina + hiTea + mandapServ;
});

// 3. Venue Cost (Standalone vs Engagement Bundled)
const venueTotal = computed(() => {
    if (form.value.isEngagementPackage) {
        if (form.value.engagementPackageType === 'swarnim') return engagementPackageRates.swarnim;
        if (form.value.engagementPackageType === 'swarnmahal') return engagementPackageRates.swarnmahal;
        return 0;
    }
    // Sum selected venues
    return form.value.selectedVenues.reduce((sum, vId) => {
        const found = venueOptions.find(opt => opt.id === vId);
        return sum + (found ? found.price : 0);
    }, 0);
});

// 4. Rooms Cost
const roomsTotal = computed(() => {
    return (Number(form.value.roomsNeeded) || 0) * (Number(form.value.roomRate) || FOODING_RATES.roomPerNight);
});

// 5. Decor & AV Package Cost
const decorAvTotal = computed(() => {
    let total = 0;
    if (!form.value.isEngagementPackage) {
        total += decorPackageRates[form.value.decorPackageType] || 0;
    }
    if (form.value.soundMicSetup) total += AV_RATES.soundMic;
    if (form.value.projectorSetup) total += AV_RATES.projector;
    if (form.value.ledWallSetup) total += AV_RATES.ledWall;
    return total;
});

// 6. Manual Addons & Meeting Pax Surcharge
const otherAddonsTotal = computed(() => {
    return (
        (Number(form.value.additionalHallCharges) || 0) +
        (Number(form.value.additionalDecorCharges) || 0) +
        paxRules.value.meetingSurcharge
    );
});

// Subtotal (Base Services before Tax)
const subtotalAmount = computed(() => {
    return foodTotal.value + extraFoodingTotal.value + venueTotal.value + roomsTotal.value + decorAvTotal.value + otherAddonsTotal.value;
});

// 18% GST / Applicable Tax
const taxAmount = computed(() => {
    return Math.round((subtotalAmount.value * 18) / 100);
});

// Gross Total Baseline (Incl. 18% GST)
const totalGrossAmount = computed(() => {
    return subtotalAmount.value + taxAmount.value;
});

// Keep financial properties synced in form
watch(
    [subtotalAmount, taxAmount, totalGrossAmount],
    ([sub, tax, gross]) => {
        form.value.subtotalAmount = sub;
        form.value.taxAmount = tax;
        form.value.totalGrossAmount = gross;
    },
    { immediate: true }
);

// -------------------------------------------------------------
// Discount Authorization Matrix:
// "ALWAYS TELL AMOUNT IN NUMBERS NOT IN %"
// - Manager: Max 5% (tell amount in numbers)
// - General Manager (GM): Max 7% (tell amount in numbers)
// - Above 7%: Harshit's call compulsory, Max 10% by Harshit (tell amount in numbers)
// -------------------------------------------------------------
const isMdOrSuperAdmin = computed(() => props.userRole === 'superadmin' || props.userRole === 'md');
const discountLimitManager = computed(() => Math.round((totalGrossAmount.value * DISCOUNT_LIMIT_PERCENTS.manager) / 100));
const discountLimitGM = computed(() => Math.round((totalGrossAmount.value * DISCOUNT_LIMIT_PERCENTS.gm) / 100));
const discountLimitHarshit = computed(() => Math.round((totalGrossAmount.value * DISCOUNT_LIMIT_PERCENTS.harshit) / 100));

const maxDiscountPercentAllowed = computed(() => {
    if (isMdOrSuperAdmin.value) return DISCOUNT_LIMIT_PERCENTS.harshit; // Max 10% (Harshit's call)
    return DISCOUNT_LIMIT_PERCENTS.manager; // Manager capped at 5%
});

// Live Discount Calculation: Currency First!
const calculatedDiscountAmount = computed(() => {
    const maxPct = maxDiscountPercentAllowed.value;
    const maxAllowedAmt = Math.round((totalGrossAmount.value * maxPct) / 100);
    if (form.value.discountInputMode === 'amount') {
        return Math.min(maxAllowedAmt, Math.max(0, Number(form.value.discountRupees) || 0));
    }
    // percent mode
    const pct = Math.min(maxPct, Math.max(0, Number(form.value.discountPercent) || 0));
    return Math.round((totalGrossAmount.value * pct) / 100);
});

// Computed percentage from amount
const calculatedDiscountPercent = computed(() => {
    if (totalGrossAmount.value === 0) return 0;
    const maxPct = maxDiscountPercentAllowed.value;
    if (form.value.discountInputMode === 'percent') {
        return Math.min(maxPct, Math.max(0, Number(form.value.discountPercent) || 0));
    }
    const rawPct = (calculatedDiscountAmount.value / totalGrossAmount.value) * 100;
    return Math.min(maxPct, Math.round(rawPct * 10) / 10);
});

const setDiscountFromAmount = (amt: number) => {
    if (isBookingFinalized.value) return;
    form.value.discountInputMode = 'amount';
    const maxAmt = Math.round((totalGrossAmount.value * maxDiscountPercentAllowed.value) / 100);
    const validAmt = Math.min(maxAmt, Math.max(0, amt));
    form.value.discountRupees = validAmt;
    form.value.discountPercent = totalGrossAmount.value > 0 ? Math.round((validAmt / totalGrossAmount.value) * 1000) / 10 : 0;
};

const setDiscountFromPercent = (pct: number) => {
    if (isBookingFinalized.value) return;
    form.value.discountInputMode = 'percent';
    const validPct = Math.min(maxDiscountPercentAllowed.value, Math.max(0, pct));
    form.value.discountPercent = validPct;
    form.value.discountRupees = Math.round((totalGrossAmount.value * validPct) / 100);
};

// Authority Tier Determination (Always expose amounts in ₹ numbers, not in %)
const authorityLevel = computed(() => {
    const pct = calculatedDiscountPercent.value;

    if (pct <= DISCOUNT_LIMIT_PERCENTS.manager) {
        return {
            tier: 'manager' as const,
            title: 'Authorized by Banquet Manager',
            signatureLabel: 'Authorized Signatory - Banquet Manager',
            badgeClass: 'bg-emerald-50 text-emerald-700 border-emerald-200',
            maxAllowedText: `Manager Limit: Max ₹${discountLimitManager.value.toLocaleString('en-IN')}`,
            isWarning: false,
        };
    }
    if (pct <= DISCOUNT_LIMIT_PERCENTS.gm) {
        return {
            tier: 'gm' as const,
            title: 'Authorized by General Manager (GM)',
            signatureLabel: 'Authorized Signatory - General Manager (GM)',
            badgeClass: 'bg-blue-50 text-blue-700 border-blue-200',
            maxAllowedText: `GM Limit: Max ₹${discountLimitGM.value.toLocaleString('en-IN')}`,
            isWarning: false,
        };
    }
    return {
        tier: 'harshit' as const,
        title: "Harshit's Call Compulsory",
        signatureLabel: "Authorized Signatory - Harshit's Approval",
        badgeClass: 'bg-amber-50 text-amber-800 border-amber-300',
        maxAllowedText: `Harshit's Call Compulsory (Max ₹${discountLimitHarshit.value.toLocaleString('en-IN')})`,
        isWarning: true,
    };
});

// Multi-Installment Advance Payment Engine
const newInstallmentAmount = ref<number | ''>('');
const newInstallmentMode = ref<'Cash' | 'UPI / QR' | 'Card' | 'Bank Transfer'>('Cash');
const newInstallmentTimestamp = ref<string>('');
const newInstallmentNote = ref<string>('');

const resetInstallmentForm = () => {
    newInstallmentAmount.value = '';
    newInstallmentMode.value = 'Cash';
    newInstallmentTimestamp.value = new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) + ' ' + new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' });
    newInstallmentNote.value = '';
};

const totalInstallmentsPaid = computed(() => {
    if (!form.value.paymentInstallments || !Array.isArray(form.value.paymentInstallments)) {
        return Number(form.value.amountPaid) || 0;
    }
    return form.value.paymentInstallments.reduce((sum, inst) => sum + (Number(inst.amount) || 0), 0);
});

// Keep form.amountPaid synchronized
watch(totalInstallmentsPaid, (total) => {
    if (form.value.paymentInstallments && form.value.paymentInstallments.length > 0) {
        form.value.amountPaid = total;
    }
});

const handleAddInstallment = () => {
    const amt = Number(newInstallmentAmount.value);
    if (!amt || amt <= 0) {
        alert('Please enter a valid installment amount in ₹');
        return;
    }
    if (!form.value.paymentInstallments) {
        form.value.paymentInstallments = [];
    }
    const stamp = newInstallmentTimestamp.value || (new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) + ' ' + new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }));
    form.value.paymentInstallments.push({
        id: 'inst-' + Date.now(),
        amount: amt,
        paymentMode: newInstallmentMode.value,
        paymentDate: stamp.split(' ')[0] || stamp,
        timestamp: stamp,
        note: newInstallmentNote.value || '',
        recordedBy: isMdOrSuperAdmin.value ? 'MD / Super Admin' : (props.userRole === 'manager' ? 'Banquet Manager' : 'Staff')
    });
    form.value.amountPaid = form.value.paymentInstallments.reduce((sum, inst) => sum + (Number(inst.amount) || 0), 0);
    logAudit(
        'payment_update',
        `Recorded advance installment of ₹${amt.toLocaleString('en-IN')} via ${newInstallmentMode.value} (${newInstallmentNote.value || 'No notes'})`
    );
    resetInstallmentForm();
};

const handleRemoveInstallment = (id: string) => {
    if (!form.value.paymentInstallments) return;
    const removed = form.value.paymentInstallments.find(i => i.id === id);
    form.value.paymentInstallments = form.value.paymentInstallments.filter(i => i.id !== id);
    form.value.amountPaid = form.value.paymentInstallments.reduce((sum, inst) => sum + (Number(inst.amount) || 0), 0);
    if (removed) {
        logAudit(
            'payment_update',
            `Removed advance installment of ₹${removed.amount.toLocaleString('en-IN')}`
        );
    }
};

const handleStep2AdvanceChange = () => {
    if (isBookingFinalized.value) return;
    const amt = Number(form.value.amountPaid) || 0;
    if (amt > 0) {
        if (!form.value.paymentInstallments || form.value.paymentInstallments.length === 0) {
            form.value.paymentInstallments = [{
                id: 'inst-' + Date.now(),
                amount: amt,
                paymentMode: form.value.paymentMode || 'Cash',
                paymentDate: form.value.paymentDate || new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }),
                timestamp: new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' }) + ' ' + new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit' }),
                note: 'Initial Advance Deposit (Step 2)',
                recordedBy: props.userRole === 'manager' ? 'Banquet Manager' : 'MD / Super Admin'
            }];
        } else {
            form.value.paymentInstallments[0].amount = amt;
            form.value.paymentInstallments[0].paymentMode = form.value.paymentMode || 'Cash';
            form.value.paymentInstallments[0].paymentDate = form.value.paymentDate || form.value.paymentInstallments[0].paymentDate;
        }
    }
};

const markAsBookedByManager = () => {
    form.value.status = 'approved_md';
    form.value.isLocked = true;
    form.value.lockedBy = props.userRole === 'manager' ? 'Banquet Manager' : 'MD / Super Admin';
    form.value.lockedAt = new Date().toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
    logAudit('booking_locked', `Banquet marked as BOOKED & locked by Banquet Manager (Voucher #${form.value.voucherNo})`);
    emit('save', { ...form.value });
    emit('close');
};

// Net and Balance Due
const netPayableAmount = computed(() => Math.max(0, totalGrossAmount.value - calculatedDiscountAmount.value));
const balanceDueAmount = computed(() => Math.max(0, netPayableAmount.value - (Number(form.value.amountPaid) || 0)));

watch(balanceDueAmount, (bal) => {
    form.value.balanceDue = bal;
}, { immediate: true });

// Multi-select toggle helper (keeps 'lawn' and 'lawn_decor' mutually exclusive)
const toggleVenue = (venueId: string) => {
    if (isBookingFinalized.value) return;
    const idx = form.value.selectedVenues.indexOf(venueId);
    if (idx > -1) {
        form.value.selectedVenues.splice(idx, 1);
    } else {
        if (venueId === 'lawn_decor') {
            const lawnIdx = form.value.selectedVenues.indexOf('lawn');
            if (lawnIdx > -1) form.value.selectedVenues.splice(lawnIdx, 1);
        } else if (venueId === 'lawn') {
            const decorIdx = form.value.selectedVenues.indexOf('lawn_decor');
            if (decorIdx > -1) form.value.selectedVenues.splice(decorIdx, 1);
        }
        form.value.selectedVenues.push(venueId);
    }
};

const toggleArrayItem = (arr: string[], item: string) => {
    const idx = arr.indexOf(item);
    if (idx > -1) {
        arr.splice(idx, 1);
    } else {
        arr.push(item);
    }
};

// Stepper Validation & Actions
const stepErrors = ref<{ voucherNo?: string; guestName?: string; phonePrimary?: string; paxGuaranteed?: string }>({});

const clearStepError = (field: 'voucherNo' | 'guestName' | 'phonePrimary' | 'paxGuaranteed') => {
    if (stepErrors.value[field]) {
        delete stepErrors.value[field];
    }
};

const goToStep = (stepNum: number) => {
    if (stepNum >= 1 && stepNum <= maxAllowedStep.value) {
        currentStep.value = stepNum;
    }
};

const nextStep = () => {
    if (currentStep.value === 1) {
        stepErrors.value = {};
        if (!form.value.voucherNo || !String(form.value.voucherNo).trim()) {
            stepErrors.value.voucherNo = 'Physical Slip / Voucher Number is required.';
        }
        if (!form.value.guestName || !form.value.guestName.trim()) {
            stepErrors.value.guestName = 'Customer / Host Full Name is required.';
        }
        if (!form.value.phonePrimary || !form.value.phonePrimary.trim()) {
            stepErrors.value.phonePrimary = 'Primary Phone Number is required.';
        }
        if (!form.value.paxGuaranteed || Number(form.value.paxGuaranteed) <= 0) {
            stepErrors.value.paxGuaranteed = 'Expected Guests / Pax count is required.';
        }
        if (Object.keys(stepErrors.value).length > 0) {
            return;
        }
    }
    if (currentStep.value < maxAllowedStep.value) {
        currentStep.value++;
    }
};

const prevStep = () => {
    stepErrors.value = {};
    if (currentStep.value > 1) {
        currentStep.value--;
    }
};

const submitReceptionStep1 = () => {
    stepErrors.value = {};
    if (!form.value.voucherNo || !String(form.value.voucherNo).trim()) {
        stepErrors.value.voucherNo = 'Physical Slip / Voucher Number is required.';
    }
    if (!form.value.guestName || !form.value.guestName.trim()) {
        stepErrors.value.guestName = 'Customer / Host Full Name is required.';
    }
    if (!form.value.phonePrimary || !form.value.phonePrimary.trim()) {
        stepErrors.value.phonePrimary = 'Primary Phone Number is required.';
    }
    if (!form.value.paxGuaranteed || Number(form.value.paxGuaranteed) <= 0) {
        stepErrors.value.paxGuaranteed = 'Expected Guests / Pax count is required.';
    }
    if (Object.keys(stepErrors.value).length > 0) {
        return;
    }
    form.value.status = 'pending_manager';
    emit('save', { ...form.value });
    emit('close');
};

const submitManagerStep2 = () => {
    form.value.status = 'pending_md';
    emit('save', { ...form.value });
    emit('close');
};

const submitMdFinalize = () => {
    form.value.status = 'approved_md';
    form.value.isLocked = true;
    form.value.approverRole = authorityLevel.value.tier;
    form.value.lockedBy = isMdOrSuperAdmin.value ? 'MD / Super Admin' : 'Banquet Manager';
    form.value.lockedAt = new Date().toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });
    form.value.mdApprovedAt = form.value.lockedAt;
    emit('save', { ...form.value });
    emit('close');
};

const approveByAuthority = () => {
    submitMdFinalize();
};

const saveAndClose = () => {
    emit('save', { ...form.value });
    emit('close');
};

// -------------------------------------------------------------
// Print Preview Computed Helpers (Every single detail for voucher)
// -------------------------------------------------------------
const currentMenuCatalog = computed<MenuCatalogTier>(() => {
    const tier = Number(form.value.menuRateTier) || effectiveMenuRate.value || 799;
    return getMenuCatalog(tier);
});

const selectedVenuesDetailed = computed(() => {
    if (form.value.isEngagementPackage) {
        if (form.value.engagementPackageType === 'swarnim') {
            return [{ name: 'Swarnim Hall with Decoration + DJ Setup', price: engagementPackageRates.swarnim, type: 'Engagement Package' }];
        }
        if (form.value.engagementPackageType === 'swarnmahal') {
            return [{ name: 'Swarnmahal Hall with Decoration + DJ Setup', price: engagementPackageRates.swarnmahal, type: 'Engagement Package' }];
        }
    }
    return form.value.selectedVenues.map(vId => {
        const found = venueOptions.find(opt => opt.id === vId);
        return found || { id: vId, name: vId.toUpperCase(), floor: 'Banquet Level', price: 40000, capacityType: 'single' };
    });
});

const selectedDecorDetails = computed(() => {
    const type = form.value.decorPackageType;
    if (type === 'standard') {
        return { name: 'Standard Decor Package', price: decorPackageRates.standard, inclusions: 'DJ Setup + Stage Backdrop + Floral Ambience + Entrance Arch + Selfie Zone' };
    }
    if (type === 'wedding') {
        return { name: 'Wedding Decoration Package', price: decorPackageRates.wedding, inclusions: 'Walkway + Side Gardening + Dual DJ + Mandap Decoration' };
    }
    if (type === 'grand') {
        return { name: 'Premium Grand Theme Package', price: decorPackageRates.grand, inclusions: 'Light + Tent + Flower Decoration + Theme Stage + Speaker Setup + Fooding Decoration' };
    }
    return null;
});

const selectedAvItems = computed(() => {
    const items: { name: string; price: number }[] = [];
    if (form.value.soundMicSetup) items.push({ name: 'Professional Sound & Cordless Mic Setup', price: AV_RATES.soundMic });
    if (form.value.projectorSetup) items.push({ name: 'HD Video Projector & High-Gain Screen', price: AV_RATES.projector });
    if (form.value.ledWallSetup) items.push({ name: 'High-Density LED Video Wall Setup', price: AV_RATES.ledWall });
    return items;
});

const extraFoodingItemsDetailed = computed(() => {
    const items: { name: string; qty: string; rate: string; total: number }[] = [];
    if (Number(form.value.engagementBreakfastPax) > 0) {
        items.push({
            name: 'Engagement Breakfast (Old Menu)',
            qty: `${form.value.engagementBreakfastPax} Pax`,
            rate: `₹${FOODING_RATES.engagementBreakfast}/pax`,
            total: form.value.engagementBreakfastPax * FOODING_RATES.engagementBreakfast
        });
    }
    if (Number(form.value.regularBreakfastPax) > 0) {
        items.push({
            name: 'Regular Indian / Continental Breakfast',
            qty: `${form.value.regularBreakfastPax} Pax`,
            rate: `₹${FOODING_RATES.regularBreakfast}/pax`,
            total: form.value.regularBreakfastPax * FOODING_RATES.regularBreakfast
        });
    }
    if (Number(form.value.bainaBoxes) > 0) {
        items.push({
            name: 'Baina Traditional Pentagon Gift Boxes',
            qty: `${form.value.bainaBoxes} Boxes`,
            rate: `₹${FOODING_RATES.bainaBox}/box`,
            total: form.value.bainaBoxes * FOODING_RATES.bainaBox
        });
    }
    if (Number(form.value.hiTeaPax) > 0) {
        items.push({
            name: 'Hi Tea Service',
            qty: `${form.value.hiTeaPax} Pax`,
            rate: `₹${FOODING_RATES.hiTea}/pax`,
            total: Number(form.value.hiTeaPax) * FOODING_RATES.hiTea
        });
    }
    if (Number(form.value.mandapServingsPax) > 0) {
        items.push({
            name: 'Mandap Ritual Catering Servings',
            qty: `${form.value.mandapServingsPax} Servings`,
            rate: `₹${FOODING_RATES.mandapServing}/serving`,
            total: form.value.mandapServingsPax * FOODING_RATES.mandapServing
        });
    }
    return items;
});

const isPdfDownloading = ref(false);

const triggerPrint = async () => {
    const wasPreviewClosed = !showPrintPreview.value;
    if (wasPreviewClosed) {
        showPrintPreview.value = true;
        await nextTick();
        await new Promise(resolve => setTimeout(resolve, 150));
    }
    printElement('printable-voucher', `Senani Banquet Voucher #${form.value.voucherNo}`);
};

const handleDownloadPdf = async () => {
    isPdfDownloading.value = true;
    await updateBarcodeAndQr();
    try {
        const success = await generateBanquetVoucherVectorPdf({
            form: form.value,
            effectiveMenuRate: effectiveMenuRate.value,
            currentMenuCatalog: currentMenuCatalog.value,
            foodTotal: foodTotal.value,
            extraFoodingTotal: extraFoodingTotal.value,
            venueTotal: venueTotal.value,
            roomsTotal: roomsTotal.value,
            decorAvTotal: decorAvTotal.value,
            otherAddonsTotal: otherAddonsTotal.value,
            subtotalAmount: subtotalAmount.value,
            taxAmount: taxAmount.value,
            totalGrossAmount: totalGrossAmount.value,
            calculatedDiscountAmount: calculatedDiscountAmount.value,
            calculatedDiscountPercent: calculatedDiscountPercent.value,
            netPayableAmount: netPayableAmount.value,
            balanceDueAmount: balanceDueAmount.value,
            selectedVenuesDetailed: selectedVenuesDetailed.value,
            paxRules: paxRules.value,
            selectedDecorDetails: selectedDecorDetails.value,
            selectedAvItems: selectedAvItems.value,
            confirmedMenuCategories: confirmedMenuCategories.value,
            authorityLevel: authorityLevel.value,
            barcodeDataUrl: barcodeDataUrl.value,
            qrCodeDataUrl: qrCodeDataUrl.value,
        }, `Senani-Banquet-Voucher-${form.value.voucherNo}.pdf`);

        if (!success) {
            // Fallback to DOM-based PDF if vector generation encountered an issue
            await downloadElementAsPdf(
                'printable-voucher',
                `Senani-Banquet-Voucher-${form.value.voucherNo}.pdf`
            );
        }
    } catch (err) {
        console.error('Vector PDF trigger failed, falling back to standard export:', err);
        await downloadElementAsPdf(
            'printable-voucher',
            `Senani-Banquet-Voucher-${form.value.voucherNo}.pdf`
        );
    } finally {
        isPdfDownloading.value = false;
    }
};

// -------------------------------------------------------------
// Interactive Menu Item Selection, Quota Limits & Lock Control
// -------------------------------------------------------------
const barcodeSvgStep2 = ref<SVGSVGElement | null>(null);
const barcodeSvgPrint = ref<SVGSVGElement | null>(null);
const barcodeDataUrl = ref<string>('');
const qrCodeDataUrl = ref<string>('');
const showAuditModal = ref(false);
const unlockSnapshot = ref<Partial<BanquetInquiry> | null>(null);

const isItemSelected = (item: string) => {
    return (form.value.selectedMenuCatalogItems || []).includes(item);
};

const getCategorySelectedCount = (items: string[]) => {
    if (!items || !items.length) return 0;
    const selected = form.value.selectedMenuCatalogItems || [];
    return items.filter(it => selected.includes(it)).length;
};

const isCategoryFull = (items: string[], maxCount: number) => {
    if (!items || !items.length || maxCount <= 0) return false;
    return getCategorySelectedCount(items) >= maxCount;
};

// Full Courses Catalog with Quotas
const allCoursesList = computed(() => {
    const cat = currentMenuCatalog.value;
    return [
        { key: 'welcomeDrinks', label: 'Welcome Drinks & Mocktails', icon: '🍹', items: cat.welcomeDrinks || [], count: cat.welcomeDrinksCount },
        { key: 'hotDrinks', label: 'Hot Beverages', icon: '☕', items: cat.hotDrinks || [], count: cat.hotDrinksCount },
        { key: 'soups', label: 'Gourmet Soups', icon: '🍲', items: cat.soups || [], count: cat.soupsCount },
        { key: 'starters', label: 'Starters & Finger Food', icon: '🍢', items: cat.starters || [], count: cat.startersCount },
        { key: 'paneer', label: 'Paneer Specialty', icon: '🥘', items: cat.paneer || [], count: cat.paneerCount },
        { key: 'dal', label: 'Dal Preparation', icon: '🍲', items: cat.dal || [], count: cat.dalCount },
        { key: 'dryVeg', label: 'Dry Seasonal Veg', icon: '🥦', items: cat.dryVeg || [], count: cat.dryVegCount },
        { key: 'gravyVeg', label: 'Rich Gravy Specialties', icon: '🍛', items: cat.gravyVeg || [], count: cat.gravyVegCount },
        { key: 'rice', label: 'Basmati Rice & Pulao', icon: '🍚', items: cat.rice || [], count: cat.riceCount },
        { key: 'raita', label: 'Curd & Raita', icon: '🥣', items: cat.raita || [], count: cat.raitaCount },
        { key: 'breads', label: 'Assorted Tandoor Breads', icon: '🍞', items: cat.breads || [], count: cat.breadsCount },
        { key: 'desserts', label: 'Royal Desserts & Halwas', icon: '🍨', items: cat.desserts || [], count: cat.dessertsCount },
        { key: 'salads', label: 'Salads & Accompaniments', icon: '🥗', items: cat.salads && cat.salads.length ? cat.salads : ['Sirka Pyaaz', 'Green Salad', 'Achaar', 'Chutney'], count: 4 },
        { key: 'liveCounters', label: 'Live Chef Counters', icon: '🍳', items: cat.liveCounters || [], count: cat.liveCountersCount },
    ].filter(c => c.items && c.items.length > 0);
});

const totalCatalogItemsCount = computed(() => {
    return allCoursesList.value.reduce((sum, c) => sum + c.items.length, 0);
});

const setQuotationMode = (active: boolean) => {
    if (isBookingFinalized.value) return;
    form.value.isQuotationMode = active;
    if (active) {
        // "kuch select nhi rhega": in quotation mode, clear selected items
        form.value.selectedMenuCatalogItems = [];
    }
};

// Culinary Tasting Menu (Clean, without unchecked clutter) for the Luxury Voucher
const confirmedMenuCategories = computed(() => {
    const catalog = currentMenuCatalog.value;
    const selected = form.value.selectedMenuCatalogItems || [];
    const isQuotation = !!form.value.isQuotationMode;
    
    const getItems = (catalogList: string[] = [], quota: number = 1) => {
        if (isQuotation) {
            // In quotation mode, show ALL food items!
            return catalogList || [];
        }
        const picked = (catalogList || []).filter(item => selected.includes(item));
        if (picked.length > 0) return picked;
        return (catalogList || []).slice(0, Math.max(1, quota));
    };

    const categories = [
        { key: 'welcomeDrinks', label: 'Welcome Drinks & Mocktails', icon: '🍹', quota: catalog.welcomeDrinksCount, items: getItems(catalog.welcomeDrinks, catalog.welcomeDrinksCount) },
        { key: 'hotDrinks', label: 'Hot Beverages', icon: '☕', quota: catalog.hotDrinksCount, items: getItems(catalog.hotDrinks, catalog.hotDrinksCount) },
        { key: 'soups', label: 'Gourmet Soups', icon: '🍲', quota: catalog.soupsCount, items: getItems(catalog.soups, catalog.soupsCount) },
        { key: 'starters', label: 'Starters & Finger Food', icon: '🍢', quota: catalog.startersCount, items: getItems(catalog.starters, catalog.startersCount) },
        { key: 'paneer', label: 'Paneer Specialty', icon: '🥘', quota: catalog.paneerCount, items: getItems(catalog.paneer, catalog.paneerCount) },
        { key: 'dal', label: 'Dal Preparation', icon: '🍲', quota: catalog.dalCount, items: getItems(catalog.dal, catalog.dalCount) },
        { key: 'dryVeg', label: 'Dry Seasonal Veg', icon: '🥦', quota: catalog.dryVegCount, items: getItems(catalog.dryVeg, catalog.dryVegCount) },
        { key: 'gravyVeg', label: 'Rich Gravy Specialties', icon: '🍛', quota: catalog.gravyVegCount, items: getItems(catalog.gravyVeg, catalog.gravyVegCount) },
        { key: 'rice', label: 'Basmati Rice & Pulao', icon: '🍚', quota: catalog.riceCount, items: getItems(catalog.rice, catalog.riceCount) },
        { key: 'raita', label: 'Curd & Raita', icon: '🥣', quota: catalog.raitaCount, items: getItems(catalog.raita, catalog.raitaCount) },
        { key: 'breads', label: 'Assorted Tandoor Breads', icon: '🍞', quota: catalog.breadsCount, items: getItems(catalog.breads, catalog.breadsCount) },
        { key: 'desserts', label: 'Royal Desserts & Halwas', icon: '🍨', quota: catalog.dessertsCount, items: getItems(catalog.desserts, catalog.dessertsCount) },
        { key: 'salads', label: 'Salads & Accompaniments', icon: '🥗', quota: 4, items: isQuotation ? (catalog.salads || ['Sirka Pyaaz', 'Green Salad', 'Achaar', 'Chutney']) : (catalog.salads && catalog.salads.length ? catalog.salads.slice(0, 4) : ['Sirka Pyaaz', 'Green Salad', 'Achaar', 'Chutney']) },
        { key: 'liveCounters', label: 'Live Chef Counters', icon: '🍳', quota: catalog.liveCountersCount, items: getItems(catalog.liveCounters, catalog.liveCountersCount) },
    ];

    return categories.filter(c => c.items.length > 0);
});

// Strict Quota Limit Enforcement (Never allow more than allowed limit)
const toggleMenuItem = (item: string, categoryItems?: string[], maxAllowed?: number) => {
    // Menu dishes remain editable even after booking contract finalization
    if (!form.value.selectedMenuCatalogItems) {
        form.value.selectedMenuCatalogItems = [];
    }
    const idx = form.value.selectedMenuCatalogItems.indexOf(item);
    if (idx > -1) {
        form.value.selectedMenuCatalogItems.splice(idx, 1);
    } else {
        if (categoryItems && maxAllowed !== undefined) {
            if (getCategorySelectedCount(categoryItems) >= maxAllowed) {
                // Quota reached! Prevent selecting more than allowed limit
                return;
            }
        }
        form.value.selectedMenuCatalogItems.push(item);
    }
};

// Ensure selections never exceed quotas for the active tier
const sanitizeCatalogSelections = () => {
    if (!form.value.selectedMenuCatalogItems || !form.value.selectedMenuCatalogItems.length) return;
    const cat = currentMenuCatalog.value;
    const allowed: string[] = [];

    const keepWithinLimit = (items: string[], max: number) => {
        if (!items || !items.length) return;
        const selected = form.value.selectedMenuCatalogItems.filter(it => items.includes(it));
        allowed.push(...selected.slice(0, max));
    };

    keepWithinLimit(cat.welcomeDrinks, cat.welcomeDrinksCount);
    keepWithinLimit(cat.hotDrinks, cat.hotDrinksCount);
    keepWithinLimit(cat.soups, cat.soupsCount);
    keepWithinLimit(cat.starters, cat.startersCount);
    keepWithinLimit(cat.dal, cat.dalCount);
    keepWithinLimit(cat.paneer, cat.paneerCount);
    keepWithinLimit(cat.dryVeg, cat.dryVegCount);
    keepWithinLimit(cat.gravyVeg, cat.gravyVegCount);
    keepWithinLimit(cat.rice, cat.riceCount);
    keepWithinLimit(cat.raita, cat.raitaCount);
    keepWithinLimit(cat.breads, cat.breadsCount);
    keepWithinLimit(cat.desserts, cat.dessertsCount);
    keepWithinLimit(cat.liveCounters, cat.liveCountersCount);

    form.value.selectedMenuCatalogItems = allowed;
};

const selectAllDefaults = () => {
    const cat = currentMenuCatalog.value;
    const picked: string[] = [];
    if (cat.welcomeDrinks) picked.push(...cat.welcomeDrinks.slice(0, cat.welcomeDrinksCount));
    if (cat.hotDrinks) picked.push(...cat.hotDrinks.slice(0, cat.hotDrinksCount));
    if (cat.soups) picked.push(...cat.soups.slice(0, cat.soupsCount));
    if (cat.starters) picked.push(...cat.starters.slice(0, cat.startersCount));
    if (cat.dal) picked.push(...cat.dal.slice(0, cat.dalCount));
    if (cat.paneer) picked.push(...cat.paneer.slice(0, cat.paneerCount));
    if (cat.dryVeg) picked.push(...cat.dryVeg.slice(0, cat.dryVegCount));
    if (cat.gravyVeg) picked.push(...cat.gravyVeg.slice(0, cat.gravyVegCount));
    if (cat.rice) picked.push(...cat.rice.slice(0, cat.riceCount));
    if (cat.raita) picked.push(...cat.raita.slice(0, cat.raitaCount));
    if (cat.breads) picked.push(...cat.breads.slice(0, cat.breadsCount));
    if (cat.desserts) picked.push(...cat.desserts.slice(0, cat.dessertsCount));
    if (cat.liveCounters) picked.push(...cat.liveCounters.slice(0, cat.liveCountersCount));
    form.value.selectedMenuCatalogItems = picked;
};

const clearMenuSelection = () => {
    form.value.selectedMenuCatalogItems = [];
};

// Render Barcode & QR Code
const updateBarcodeAndQr = async () => {
    if (typeof window === 'undefined') return;
    const vNo = form.value.voucherNo || '1';
    const verifyUrl = `${window.location.origin}/verify/voucher?v=${vNo}`;
    qrCodeDataUrl.value = await generateQrCodeDataUrl(verifyUrl, 160);

    const sig = form.value.digitalSignature || `SN-SIG-${vNo}`;
    barcodeDataUrl.value = generateBarcodeDataUrl(sig, 28);

    await nextTick();
    if (barcodeSvgStep2.value) {
        renderSlimBarcode(barcodeSvgStep2.value, sig, 22);
    }
    if (barcodeSvgPrint.value) {
        renderSlimBarcode(barcodeSvgPrint.value, sig, 24);
    }
};

// Manager Deal Lock / Freeze Mechanism with Full Audit Trail Tracking
const toggleDealLock = () => {
    if (form.value.status === 'approved_md') {
        return;
    }
    form.value.isLocked = !form.value.isLocked;

    if (!form.value.auditLog) {
        form.value.auditLog = [];
    }

    const timestamp = new Date().toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
    });

    if (form.value.isLocked) {
        // Enforce quota sanity before lock
        sanitizeCatalogSelections();

        // 1. Check if there were edits made while deal was unlocked
        if (unlockSnapshot.value) {
            const diffs = diffInquiryChanges(unlockSnapshot.value, form.value);
            if (diffs.length > 0) {
                form.value.auditLog.push({
                    id: 'aud-' + Date.now() + '-upd',
                    timestamp,
                    action: 'updated',
                    actor: 'Banquet Operations Manager',
                    details: `Inquiry details updated (${diffs.length} fields modified)`,
                    changes: diffs,
                });
            }
            unlockSnapshot.value = null;
        }

        // 2. Generate new versioned Digital Signature
        const lockCount = form.value.auditLog.filter(a => a.action === 'locked').length + 1;
        const newSig = generateDigitalSignature(form.value.voucherNo, lockCount);
        form.value.digitalSignature = newSig;
        form.value.barcodeValue = newSig;
        form.value.lockedAt = timestamp;
        form.value.lockedBy = 'Banquet Operations Manager';

        // 3. Log Lock Event
        form.value.auditLog.push({
            id: 'aud-' + Date.now() + '-lck',
            timestamp,
            action: 'locked',
            actor: 'Banquet Operations Manager',
            details: 'Deal sealed & frozen. Cryptographic digital signature generated.',
            digitalSignature: newSig,
        });

        updateBarcodeAndQr();
    } else {
        // UNLOCKING DEAL
        unlockSnapshot.value = JSON.parse(JSON.stringify(form.value));
        const prevSig = form.value.digitalSignature;
        form.value.unlockedAt = timestamp;
        form.value.unlockedBy = 'Banquet Operations Manager';

        form.value.auditLog.push({
            id: 'aud-' + Date.now() + '-unl',
            timestamp,
            action: 'unlocked',
            actor: 'Banquet Operations Manager',
            details: 'Deal unlocked for menu revision and client adjustments.',
            previousSignature: prevSig,
        });
    }

    emit('save', { ...form.value });
};

// Share Link Helpers
const showShareModal = ref(false);
const copySuccess = ref(false);

const getGuestPortalUrl = computed(() => {
    if (typeof window === 'undefined') return '';
    return buildGuestPortalUrl(window.location.origin, form.value);
});

const copyGuestLink = async () => {
    if (typeof navigator !== 'undefined' && navigator.clipboard) {
        await navigator.clipboard.writeText(getGuestPortalUrl.value);
        copySuccess.value = true;
        setTimeout(() => {
            copySuccess.value = false;
        }, 2500);
    }
};

const shareOnWhatsApp = () => {
    const phone = form.value.phonePrimary ? form.value.phonePrimary.replace(/[^0-9]/g, '') : '';
    const msg = encodeURIComponent(
        `Namaste ${form.value.guestName} Ji,\n\nPlease select your preferred catering menu and service options for your upcoming ${form.value.eventType} (Voucher #${form.value.voucherNo}) at Hotel Pleasant View (Senani):\n\n${getGuestPortalUrl.value}\n\nThank you,\nSenani Banquet Management`
    );
    const targetPhone = phone ? `91${phone.slice(-10)}` : '';
    const url = targetPhone ? `https://wa.me/${targetPhone}?text=${msg}` : `https://wa.me/?text=${msg}`;
    window.open(url, '_blank');
};
</script>

<template>
    <div
        v-if="show"
        class="fixed inset-0 z-50 flex items-center justify-center p-1 sm:p-2 md:p-3 bg-slate-900/70 backdrop-blur-xs animate-in fade-in"
    >
        <!-- FULL-WIDTH MODERN WIZARD MODAL (w-[98vw] max-w-[1720px]) -->
        <div class="relative w-[98vw] max-w-[1720px] h-[95vh] flex flex-col rounded-2xl bg-white border border-slate-200 shadow-2xl overflow-hidden font-sans">

            <!-- ===================================================== -->
            <!-- MODAL HEADER: Title + 3-Stage Progress Stepper         -->
            <!-- ===================================================== -->
            <div class="shrink-0 bg-white border-b border-slate-200 px-4 sm:px-6 py-2.5 select-none">
                <div class="flex items-center justify-between">
                    <div class="flex items-center gap-3">
                        <div class="min-w-[42px] px-2.5 h-8.5 rounded-xl bg-[#F0EBFF] text-[#673DE6] flex items-center justify-center font-black text-sm border border-[#E0D7FE] font-mono shrink-0">
                            #{{ form.voucherNo || '---' }}
                        </div>
                        <div>
                            <div class="flex items-center gap-2">
                                <h2 class="text-sm sm:text-base font-extrabold text-slate-900 tracking-tight">
                                    Hotel & Banquet Event Inquiry Workflow
                                </h2>
                                <span
                                    v-if="form.status === 'approved_md'"
                                    class="rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 inline-flex items-center gap-1 border border-emerald-200"
                                >
                                    <CheckCircle2 class="h-3 w-3" /> {{ authorityLevel.title }}
                                </span>
                                <span
                                    v-else-if="form.status === 'pending_md'"
                                    class="rounded-full bg-blue-100 px-2 py-0.5 text-[10px] font-bold text-blue-700 border border-blue-200 inline-flex items-center gap-1"
                                >
                                    <Clock class="h-3 w-3" /> Awaiting MD Final Approval
                                </span>
                                <span
                                    v-else-if="form.status === 'pending_manager'"
                                    class="rounded-full bg-purple-100 px-2 py-0.5 text-[10px] font-bold text-purple-700 border border-purple-200 inline-flex items-center gap-1"
                                >
                                    <Clock class="h-3 w-3" /> Awaiting Banquet Manager
                                </span>
                                <span
                                    v-else
                                    class="rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 border border-amber-200"
                                >
                                    Reception Intake Draft
                                </span>
                            </div>
                            <p class="text-[11px] text-slate-500">
                                Senani Hotel Pleasant View • Manika Cinema Road, Civil Lines, Raebareli
                            </p>
                        </div>
                    </div>

                    <!-- Top Action & Close Buttons -->
                    <div class="flex items-center gap-2">
                        <!-- Always Accessible Print Form / Voucher Button for Receptionist & All Roles -->
                        <button
                            type="button"
                            @click="showPrintPreview = true"
                            class="h-8 px-3 rounded-lg border border-purple-200 bg-purple-50 text-[#673DE6] hover:bg-purple-600 hover:text-white text-xs font-bold transition flex items-center gap-1.5 shadow-2xs cursor-pointer"
                            title="Print Official Voucher & Full Quotation Bill at any stage"
                        >
                            <Printer class="h-3.5 w-3.5" />
                            <span>Print Voucher / Bill</span>
                        </button>

                        <button
                            type="button"
                            @click="handleDownloadPdf"
                            :disabled="isPdfDownloading"
                            class="h-8 px-2.5 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white text-xs font-bold transition flex items-center gap-1 disabled:opacity-60 disabled:cursor-wait cursor-pointer shadow-2xs"
                            title="Download PDF Dossier"
                        >
                            <Loader2 v-if="isPdfDownloading" class="h-3.5 w-3.5 animate-spin" />
                            <Download v-else class="h-3.5 w-3.5" />
                            <span class="hidden sm:inline">{{ isPdfDownloading ? 'Generating…' : 'PDF' }}</span>
                        </button>

                        <!-- Close Button -->
                        <button
                            type="button"
                            @click="$emit('close')"
                            class="h-8 w-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition cursor-pointer"
                        >
                            <X class="h-4 w-4" />
                        </button>
                    </div>
                </div>

                <!-- Role-Aware Interactive Stepper Navigation -->
                <div
                    class="grid gap-2 sm:gap-3 pt-2.5"
                    :class="visibleSteps.length === 1 ? 'grid-cols-1' : (visibleSteps.length === 2 ? 'grid-cols-2' : 'grid-cols-3')"
                >
                    <button
                        v-for="s in visibleSteps"
                        :key="s.num"
                        type="button"
                        @click="goToStep(s.num)"
                        :class="[
                            'flex items-center justify-center gap-2 py-1.5 px-3 rounded-lg text-xs font-bold transition text-left',
                            currentStep === s.num
                                ? 'bg-[#673DE6] text-white shadow-xs'
                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200/80'
                        ]"
                    >
                        <span
                            class="h-4.5 w-4.5 rounded-full flex items-center justify-center text-[10px] font-black"
                            :class="currentStep === s.num ? 'bg-white text-[#673DE6]' : 'bg-slate-300 text-slate-700'"
                        >
                            {{ s.num }}
                        </span>
                        <span class="truncate">{{ s.title }}</span>
                    </button>
                </div>
            </div>

            <!-- ===================================================== -->
            <!-- MODAL BODY: SCROLLABLE FULL-WIDTH CONTENT             -->
            <!-- ===================================================== -->
            <div class="flex-1 overflow-y-auto px-4 sm:px-6 py-4 bg-[#F8F9FD] custom-scrollbar">

                <!-- ------------------------------------------------- -->
                <!-- STEP 1: RECEPTION DESK INTAKE                     -->
                <!-- ------------------------------------------------- -->
                <div v-if="currentStep === 1" class="space-y-4 animate-in fade-in duration-150 max-w-6xl mx-auto">
                    <!-- Reception Fast Print & Live Quotation Summary Bar -->
                    <div class="p-3.5 rounded-xl bg-gradient-to-r from-purple-50 via-indigo-50/50 to-emerald-50/60 border border-purple-200/80 flex flex-wrap items-center justify-between gap-3 shadow-2xs">
                        <div class="flex items-center gap-2.5">
                            <div class="h-9 w-9 rounded-lg bg-[#673DE6] text-white flex items-center justify-center shadow-xs shrink-0">
                                <FileText class="h-4.5 w-4.5" />
                            </div>
                            <div>
                                <div class="flex items-center gap-2">
                                    <span class="text-xs font-black text-slate-900">Reception Desk Intake</span>
                                    <span
                                        class="text-[10px] font-bold px-2 py-0.5 rounded-full"
                                        :class="form.status === 'approved_md' ? 'bg-emerald-100 text-emerald-800 border border-emerald-300' : (form.status === 'pending_md' ? 'bg-purple-100 text-purple-800 border border-purple-300' : (form.status === 'pending_manager' ? 'bg-indigo-100 text-indigo-800 border border-indigo-300' : 'bg-amber-100 text-amber-800 border border-amber-300'))"
                                    >
                                        {{ form.status === 'approved_md' ? '✅ Confirmed & Booked' : (form.status === 'pending_md' ? '⏳ Manager Costed / Awaiting MD' : (form.status === 'pending_manager' ? '📤 Forwarded to Manager' : '📝 Draft Intake')) }}
                                    </span>
                                </div>
                                <p class="text-[11px] text-slate-600 mt-0.5">
                                    Expected: <strong class="text-slate-900 font-bold font-mono">{{ form.paxGuaranteed || 0 }} Pax</strong>
                                    <span class="text-slate-300 mx-1.5">•</span>
                                    <span class="text-slate-600 font-mono">Slip #{{ form.voucherNo }}</span>
                                    <span class="text-slate-300 mx-1.5">•</span>
                                    <span class="text-slate-600 font-mono">Date: {{ form.inquiryDate }}</span>
                                </p>
                            </div>
                        </div>
                        <div v-if="userRole !== 'reception'" class="flex items-center gap-2">
                            <button
                                type="button"
                                @click="showPrintPreview = true"
                                class="h-8 px-3.5 rounded-lg bg-[#673DE6] hover:bg-[#5832D0] text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                            >
                                <Printer class="h-3.5 w-3.5" />
                                <span>Print Quotation / Voucher</span>
                            </button>
                            <button
                                type="button"
                                @click="handleDownloadPdf"
                                :disabled="isPdfDownloading"
                                class="h-8 px-3 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white text-xs font-bold transition flex items-center gap-1.5 disabled:opacity-60 cursor-pointer shadow-2xs"
                            >
                                <Loader2 v-if="isPdfDownloading" class="h-3.5 w-3.5 animate-spin" />
                                <Download v-else class="h-3.5 w-3.5" />
                                <span>PDF</span>
                            </button>
                        </div>
                    </div>
                    <!-- Finalized & Sealed Booking Notice -->
                    <div v-if="isBookingFinalized" class="p-3 rounded-xl bg-amber-50 border border-amber-300 text-amber-950 text-xs flex items-center justify-between gap-2 shadow-2xs">
                        <div class="flex items-center gap-2 font-bold">
                            <Lock class="h-4 w-4 text-amber-700 shrink-0" />
                            <span>Booking Finalized & Contract Sealed: Customer profile and schedule are locked (Read-Only). Only catering menu dishes can be adjusted in Step 2.</span>
                        </div>
                        <span class="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-amber-200 text-amber-900 shrink-0">LOCKED</span>
                    </div>

                    <!-- Guest Profile Card -->
                    <div class="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4">
                        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
                            <h3 class="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
                                <User class="h-4 w-4 text-[#673DE6]" />
                                Customer / Host Information
                            </h3>
                            <span class="text-xs font-mono font-bold text-[#673DE6] bg-purple-50 px-2.5 py-0.5 rounded-md border border-purple-200">
                                Slip #{{ form.voucherNo || '---' }}
                            </span>
                        </div>

                        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                            <div>
                                <label class="block text-[11px] font-bold text-slate-700 mb-1 flex items-center justify-between">
                                    <span class="flex items-center gap-1">
                                        <Tag class="h-3 w-3 text-[#673DE6]" />
                                        <span>Physical Slip / Voucher # *</span>
                                    </span>
                                    <span class="text-[9.5px] text-slate-400 font-normal">Auto-generated serial</span>
                                </label>
                                <div class="relative">
                                    <span class="absolute left-3 top-2 text-xs font-mono font-black text-[#673DE6]">#</span>
                                    <input
                                        :value="form.voucherNo"
                                        type="text"
                                        readonly
                                        disabled
                                        class="w-full h-8.5 rounded-lg border border-slate-200 bg-slate-100 pl-7 pr-3 text-xs text-slate-700 font-mono font-bold cursor-not-allowed select-none"
                                        title="Auto-generated serial voucher number (Non-editable)"
                                    />
                                </div>
                            </div>

                            <div>
                                <label class="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
                                    <Calendar class="h-3 w-3 text-slate-500" />
                                    <span>Slip Date</span>
                                    <span class="text-[9.5px] text-slate-400 font-normal ml-auto">Auto-picked</span>
                                </label>
                                <input
                                    :value="form.inquiryDate"
                                    type="text"
                                    readonly
                                    disabled
                                    class="w-full h-8.5 rounded-lg border border-slate-200 bg-slate-100 px-3 text-xs text-slate-700 font-mono font-semibold cursor-not-allowed select-none"
                                    title="Auto-picked slip date (Non-editable)"
                                />
                            </div>

                            <div class="sm:col-span-2">
                                <label class="block text-[11px] font-bold text-slate-700 mb-1">
                                    Customer / Host Full Name *
                                </label>
                                <input
                                    v-model="form.guestName"
                                    @input="clearStepError('guestName')"
                                    type="text"
                                    required
                                    :disabled="isBookingFinalized"
                                    placeholder="e.g. Mr. Rajesh Kumar / Host Name"
                                    :class="[
                                        'w-full h-8.5 rounded-lg border px-3 text-xs text-slate-900 focus:bg-white focus:outline-none transition',
                                        stepErrors.guestName ? 'border-rose-400 bg-rose-50/50 focus:border-rose-500' : 'border-slate-200 bg-slate-50/60 focus:border-[#673DE6]',
                                        isBookingFinalized ? 'bg-slate-100! text-slate-600! cursor-not-allowed select-none' : ''
                                    ]"
                                />
                                <span v-if="stepErrors.guestName" class="text-[10px] text-rose-600 font-bold mt-0.5 block">
                                    {{ stepErrors.guestName }}
                                </span>
                            </div>

                            <div>
                                <label class="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
                                    <Phone class="h-3 w-3 text-emerald-600" />
                                    Phone No. (Primary) *
                                </label>
                                <input
                                    v-model="form.phonePrimary"
                                    @input="clearStepError('phonePrimary')"
                                    type="tel"
                                    required
                                    :disabled="isBookingFinalized"
                                    placeholder="e.g. 8115711507"
                                    :class="[
                                        'w-full h-8.5 rounded-lg border px-3 text-xs text-slate-900 focus:bg-white focus:outline-none transition font-mono',
                                        stepErrors.phonePrimary ? 'border-rose-400 bg-rose-50/50 focus:border-rose-500' : 'border-slate-200 bg-slate-50/60 focus:border-[#673DE6]',
                                        isBookingFinalized ? 'bg-slate-100! text-slate-600! cursor-not-allowed select-none' : ''
                                    ]"
                                />
                                <span v-if="stepErrors.phonePrimary" class="text-[10px] text-rose-600 font-bold mt-0.5 block">
                                    {{ stepErrors.phonePrimary }}
                                </span>
                            </div>

                            <div>
                                <label class="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
                                    <Phone class="h-3 w-3 text-slate-400" />
                                    Phone No. (Alternate / Secondary)
                                </label>
                                <input
                                    v-model="form.phoneSecondary"
                                    type="tel"
                                    :disabled="isBookingFinalized"
                                    placeholder="e.g. 7081219880"
                                    :class="[
                                        'w-full h-8.5 rounded-lg border border-slate-200 bg-slate-50/60 px-3 text-xs text-slate-900 focus:bg-white focus:border-[#673DE6] focus:outline-none transition font-mono',
                                        isBookingFinalized ? 'bg-slate-100! text-slate-600! cursor-not-allowed select-none' : ''
                                    ]"
                                />
                            </div>

                            <div>
                                <label class="block text-[11px] font-bold text-slate-700 mb-1">
                                    Event / Function Type *
                                </label>
                                <input
                                    v-model="form.eventType"
                                    type="text"
                                    :disabled="isBookingFinalized"
                                    placeholder="e.g. Wedding Reception, Engagement, Tilak, Corporate Meeting"
                                    :class="[
                                        'w-full h-8.5 rounded-lg border border-slate-200 bg-slate-50/60 px-3 text-xs text-slate-900 focus:bg-white focus:border-[#673DE6] focus:outline-none transition',
                                        isBookingFinalized ? 'bg-slate-100! text-slate-600! cursor-not-allowed select-none' : ''
                                    ]"
                                />
                            </div>

                            <div>
                                <label class="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
                                    <Users class="h-3.5 w-3.5 text-[#673DE6]" />
                                    <span>Expected Guests / Pax Count *</span>
                                </label>
                                <div class="relative">
                                    <input
                                        v-model.number="form.paxGuaranteed"
                                        @input="clearStepError('paxGuaranteed')"
                                        type="number"
                                        min="1"
                                        required
                                        :disabled="isBookingFinalized"
                                        placeholder="e.g. 150"
                                        :class="[
                                            'w-full h-8.5 rounded-lg border px-3 pr-14 text-xs text-slate-900 focus:bg-white focus:outline-none transition font-bold font-mono',
                                            stepErrors.paxGuaranteed ? 'border-rose-400 bg-rose-50/50 focus:border-rose-500' : 'border-slate-200 bg-slate-50/60 focus:border-[#673DE6]',
                                            isBookingFinalized ? 'bg-slate-100! text-slate-600! cursor-not-allowed select-none' : ''
                                        ]"
                                    />
                                    <span class="absolute right-3 top-2 text-[10px] text-slate-500 font-bold uppercase pointer-events-none">Pax</span>
                                </div>
                                <span v-if="stepErrors.paxGuaranteed" class="text-[10px] text-rose-600 font-bold mt-0.5 block">
                                    {{ stepErrors.paxGuaranteed }}
                                </span>
                            </div>

                            <div class="sm:col-span-2">
                                <label class="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
                                    <Mail class="h-3 w-3 text-blue-500" />
                                    Email Address (Optional)
                                </label>
                                <input
                                    v-model="form.email"
                                    type="email"
                                    :disabled="isBookingFinalized"
                                    placeholder="e.g. guest@domain.com"
                                    :class="[
                                        'w-full h-8.5 rounded-lg border border-slate-200 bg-slate-50/60 px-3 text-xs text-slate-900 focus:bg-white focus:border-[#673DE6] focus:outline-none transition',
                                        isBookingFinalized ? 'bg-slate-100! text-slate-600! cursor-not-allowed select-none' : ''
                                    ]"
                                />
                            </div>

                            <div class="sm:col-span-2">
                                <label class="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
                                    <MapPin class="h-3 w-3 text-rose-500" />
                                    City / Address
                                </label>
                                <input
                                    v-model="form.address"
                                    type="text"
                                    :disabled="isBookingFinalized"
                                    placeholder="e.g. Civil Lines, Raebareli"
                                    :class="[
                                        'w-full h-8.5 rounded-lg border border-slate-200 bg-slate-50/60 px-3 text-xs text-slate-900 focus:bg-white focus:border-[#673DE6] focus:outline-none transition',
                                        isBookingFinalized ? 'bg-slate-100! text-slate-600! cursor-not-allowed select-none' : ''
                                    ]"
                                />
                            </div>
                        </div>
                    </div>

                    <!-- Event Schedule & Dates -->
                    <div class="bg-white p-4 sm:p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4">
                        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
                            <h3 class="text-xs sm:text-sm font-bold text-slate-900 flex items-center gap-2">
                                <Calendar class="h-4 w-4 text-[#673DE6]" />
                                Function Date & Reserved Timing Slots
                            </h3>
                            <span class="text-[10px] text-slate-400">Voucher Slot Reservation</span>
                        </div>

                        <div class="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3.5">
                            <div>
                                <label class="block text-[11px] font-bold text-slate-700 mb-1">
                                    Function Date (From)
                                </label>
                                <input
                                    v-model="form.functionDateFrom"
                                    type="date"
                                    :disabled="isBookingFinalized"
                                    :class="[
                                        'w-full h-8.5 rounded-lg border border-slate-200 bg-slate-50/60 px-3 text-xs text-slate-900 focus:bg-white focus:border-[#673DE6] focus:outline-none transition',
                                        isBookingFinalized ? 'bg-slate-100! text-slate-600! cursor-not-allowed select-none' : ''
                                    ]"
                                />
                            </div>

                            <div>
                                <label class="block text-[11px] font-bold text-slate-700 mb-1">
                                    Function Date (To)
                                </label>
                                <input
                                    v-model="form.functionDateTo"
                                    type="date"
                                    :disabled="isBookingFinalized"
                                    :class="[
                                        'w-full h-8.5 rounded-lg border border-slate-200 bg-slate-50/60 px-3 text-xs text-slate-900 focus:bg-white focus:border-[#673DE6] focus:outline-none transition',
                                        isBookingFinalized ? 'bg-slate-100! text-slate-600! cursor-not-allowed select-none' : ''
                                    ]"
                                />
                            </div>

                            <div>
                                <label class="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
                                    <Clock class="h-3 w-3 text-slate-400" />
                                    Time (From)
                                </label>
                                <input
                                    v-model="form.timeFrom"
                                    type="time"
                                    :disabled="isBookingFinalized"
                                    :class="[
                                        'w-full h-8.5 rounded-lg border border-slate-200 bg-slate-50/60 px-3 text-xs text-slate-900 focus:bg-white focus:border-[#673DE6] focus:outline-none transition',
                                        isBookingFinalized ? 'bg-slate-100! text-slate-600! cursor-not-allowed select-none' : ''
                                    ]"
                                />
                            </div>

                            <div>
                                <label class="block text-[11px] font-bold text-slate-700 mb-1 flex items-center gap-1">
                                    <Clock class="h-3 w-3 text-slate-400" />
                                    Time (To)
                                </label>
                                <input
                                    v-model="form.timeTo"
                                    type="time"
                                    :disabled="isBookingFinalized"
                                    :class="[
                                        'w-full h-8.5 rounded-lg border border-slate-200 bg-slate-50/60 px-3 text-xs text-slate-900 focus:bg-white focus:border-[#673DE6] focus:outline-none transition',
                                        isBookingFinalized ? 'bg-slate-100! text-slate-600! cursor-not-allowed select-none' : ''
                                    ]"
                                />
                            </div>
                        </div>
                    </div>
                </div>

                <!-- ------------------------------------------------- -->
                <!-- STEP 2: BANQUET MANAGER FULL-WIDTH ENGINE         -->
                <!-- ------------------------------------------------- -->
                <div v-if="currentStep === 2" class="space-y-4 animate-in fade-in duration-150">

                    <!-- Finalized Booking Notice (Menu Editable) -->
                    <div v-if="isBookingFinalized" class="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-950 text-xs flex items-center justify-between gap-2 shadow-2xs">
                        <div class="flex items-center gap-2">
                            <Utensils class="h-4 w-4 text-emerald-600 shrink-0" />
                            <div>
                                <span class="font-bold text-emerald-900">Contract Finalized — Menu Dishes Editable:</span>
                                <span class="text-emerald-800 ml-1">You can customize food course dishes and items below. Halls, packages, pax, rates, and costing remain locked.</span>
                            </div>
                        </div>
                        <span class="px-2 py-0.5 rounded text-[10px] font-mono font-bold bg-emerald-200 text-emerald-900 shrink-0">MENU EDITABLE</span>
                    </div>

                    <!-- Live Pax Validation Banner -->
                    <div
                        v-if="paxRules.isBelowMin || paxRules.isAboveMax || form.isMeetingSetup"
                        class="p-3 rounded-xl border flex flex-wrap items-center justify-between gap-3 text-xs"
                        :class="[
                            paxRules.meetingSurcharge > 0
                                ? 'bg-rose-50 border-rose-200 text-rose-800'
                                : 'bg-purple-50 border-purple-200 text-purple-900'
                        ]"
                    >
                        <div class="flex items-center gap-2">
                            <AlertTriangle class="h-4 w-4 shrink-0 text-amber-600" />
                            <div>
                                <span class="font-bold">{{ paxRules.label }} Capacity Rule:</span>
                                <span> Min Guaranteed: <strong>{{ paxRules.minPax }} Pax</strong> | Max: <strong>{{ paxRules.maxPax }} Pax</strong>.</span>
                                <span v-if="paxRules.isBelowMin" class="ml-1 text-rose-700 font-bold">
                                    Current {{ form.paxGuaranteed }} Pax is below guaranteed minimum.
                                </span>
                            </div>
                        </div>
                        <div v-if="paxRules.meetingSurcharge > 0" class="flex items-center gap-2 font-bold text-rose-700 bg-white/80 px-2.5 py-1 rounded-lg border border-rose-300">
                            <span>Meeting Below-Pax Surcharge Applied:</span>
                            <span class="font-mono text-sm">+₹{{ paxRules.meetingSurcharge.toLocaleString('en-IN') }} (6 Hr Slot)</span>
                        </div>
                    </div>

                    <!-- Manager Catering Control & Deal Lock Bar: Calibrated Single-Row Layout -->
                    <div class="p-2.5 rounded-xl bg-gradient-to-r from-purple-50 via-white to-purple-50 border border-purple-200 flex items-center justify-between gap-2 text-xs shadow-2xs overflow-x-auto flex-nowrap">
                        <div class="flex items-center gap-2 shrink-0">
                            <!-- Deal Lock / Unlock Status Button -->
                            <div v-if="isBookingFinalized" class="flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-amber-50 border border-amber-300 text-amber-950 font-bold shrink-0">
                                <div class="flex items-center gap-1 text-xs">
                                    <Lock class="h-3.5 w-3.5 text-amber-700 shrink-0" />
                                    <span>🔒 {{ form.status === 'approved_md' ? 'Finalized' : 'Locked' }}</span>
                                </div>
                                <button
                                    type="button"
                                    @click="showAuditModal = true"
                                    class="px-1.5 py-0.5 rounded bg-purple-100 hover:bg-purple-200 text-purple-900 text-[10.5px] font-bold border border-purple-200 cursor-pointer transition flex items-center gap-0.5 shrink-0"
                                    title="View Audit Log"
                                >
                                    <History class="h-3 w-3 text-purple-700" />
                                    <span>Audit ({{ form.auditLog?.length || 0 }})</span>
                                </button>
                                <span v-if="form.status === 'approved_md'" class="px-1.5 py-0.5 rounded bg-emerald-100 text-emerald-800 text-[10.5px] font-bold border border-emerald-200 shrink-0">
                                    Menu Open
                                </span>
                                <button
                                    v-else
                                    type="button"
                                    @click="toggleDealLock"
                                    class="px-2 py-0.5 rounded bg-amber-600 hover:bg-amber-700 text-white text-[11px] font-black cursor-pointer transition shadow-2xs shrink-0"
                                >
                                    Unlock
                                </button>
                            </div>
                            <div v-else class="flex items-center gap-1.5 shrink-0">
                                <button
                                    type="button"
                                    @click="toggleDealLock"
                                    class="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500 hover:bg-amber-600 text-white font-bold text-xs transition shadow-2xs cursor-pointer shrink-0"
                                    title="Freeze catering choices so no further edits can be made"
                                >
                                    <Lock class="h-3 w-3" />
                                    <span>Lock Deal</span>
                                </button>
                                <span class="text-[11px] text-emerald-700 font-bold bg-emerald-50 px-2 py-0.5 rounded border border-emerald-200 shrink-0">
                                    🟢 Menu Open
                                </span>
                                <button
                                    v-if="form.auditLog && form.auditLog.length"
                                    type="button"
                                    @click="showAuditModal = true"
                                    class="px-1.5 py-0.5 rounded bg-slate-100 hover:bg-slate-200 text-slate-700 text-[10.5px] font-bold border border-slate-300 cursor-pointer transition flex items-center gap-1 shrink-0"
                                >
                                    <History class="h-3 w-3 text-slate-600" />
                                    <span>({{ form.auditLog.length }})</span>
                                </button>
                            </div>

                            <div class="text-slate-300 shrink-0">|</div>

                            <!-- Mode Selector Switcher: Quotation Mode vs Confirmed Selection -->
                            <div class="inline-flex p-0.5 bg-slate-200/90 rounded-lg border border-slate-300 text-xs shadow-2xs shrink-0" :class="{ 'opacity-60 pointer-events-none': isBookingFinalized }">
                                <button
                                    type="button"
                                    @click="setQuotationMode(true)"
                                    :disabled="isBookingFinalized"
                                    class="flex items-center gap-1 px-2.5 py-1 rounded-md font-bold text-xs transition cursor-pointer shrink-0"
                                    :class="form.isQuotationMode 
                                        ? 'bg-purple-700 text-white shadow-xs' 
                                        : 'text-slate-700 hover:text-purple-900 hover:bg-white/60'"
                                    title="Quotation Mode: Prospective offer with all catalog items shown without dish selection"
                                >
                                    <FileText class="h-3 w-3" />
                                    <span>📋 Quotation</span>
                                </button>
                                <button
                                    type="button"
                                    @click="setQuotationMode(false)"
                                    :disabled="isBookingFinalized"
                                    class="flex items-center gap-1 px-2.5 py-1 rounded-md font-bold text-xs transition cursor-pointer shrink-0"
                                    :class="!form.isQuotationMode 
                                        ? 'bg-[#673DE6] text-white shadow-xs' 
                                        : 'text-slate-700 hover:text-purple-900 hover:bg-white/60'"
                                    title="Confirmed Menu Mode: Select specific dishes according to tier quota"
                                >
                                    <CheckCircle2 class="h-3 w-3" />
                                    <span>🎯 Confirmed Menu</span>
                                </button>
                            </div>

                            <!-- Selected Status / Counter -->
                            <div v-if="form.isQuotationMode" class="flex items-center gap-1 text-[11px] text-purple-900 font-bold bg-purple-100 px-2.5 py-1 rounded-lg border border-purple-200 shrink-0">
                                <Sparkles class="h-3 w-3 text-purple-600 shrink-0" />
                                <span>All {{ totalCatalogItemsCount }} Items</span>
                            </div>
                            <div v-else class="flex items-center gap-1 text-[11px] text-slate-700 shrink-0">
                                <Utensils class="h-3.5 w-3.5 text-[#673DE6]" />
                                <span>Dishes:</span>
                                <strong class="font-mono text-purple-700 font-black">{{ form.selectedMenuCatalogItems?.length || 0 }}</strong>
                            </div>
                        </div>

                        <!-- Right Action Buttons in One Row -->
                        <div class="flex items-center gap-1.5 shrink-0">
                            <template v-if="!form.isQuotationMode">
                                <button
                                    type="button"
                                    @click="selectAllDefaults"
                                    class="px-2.5 py-1 rounded-lg bg-white border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-bold transition cursor-pointer shrink-0"
                                    title="Auto-select recommended dishes according to official tier quotas"
                                >
                                    ✨ Recommended
                                </button>
                                <button
                                    type="button"
                                    @click="clearMenuSelection"
                                    class="px-2 py-1 rounded-lg bg-white border border-slate-200 hover:bg-rose-50 hover:text-rose-700 text-slate-500 text-xs font-semibold transition cursor-pointer shrink-0"
                                    title="Clear all chosen items"
                                >
                                    Clear
                                </button>
                            </template>
                            <button
                                type="button"
                                @click="shareOnWhatsApp"
                                class="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs transition shadow-xs cursor-pointer shrink-0"
                                :title="'Send direct WhatsApp link to customer ' + (form.phonePrimary ? '(' + form.phonePrimary + ')' : '')"
                            >
                                <MessageCircle class="h-3.5 w-3.5" />
                                <span>WhatsApp</span>
                            </button>
                            <button
                                type="button"
                                @click="showShareModal = true"
                                class="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[#673DE6] hover:bg-[#5832D0] text-white font-bold text-xs transition shadow-xs cursor-pointer shrink-0"
                                title="Share guest portal link with client to choose dishes"
                            >
                                <Share2 class="h-3.5 w-3.5" />
                                <span>Share</span>
                            </button>
                        </div>
                    </div>

                    <!-- 3-COLUMN FULL-WIDTH LAYOUT -->
                    <div class="grid grid-cols-1 lg:grid-cols-12 gap-4">

                        <!-- COLUMN 1 (4 Cols): Venues, Packages & Pax Setup -->
                        <div class="lg:col-span-4 space-y-4">
                            <!-- Venue Selection Card -->
                            <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-3">
                                <div class="flex items-center justify-between border-b border-slate-100 pb-2">
                                    <h3 class="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                                        <Building2 class="h-3.5 w-3.5 text-[#673DE6]" />
                                        Venue / Hall Inventory
                                    </h3>
                                    <span class="text-[10px] font-bold font-mono text-purple-700">
                                        ₹{{ venueTotal.toLocaleString('en-IN') }}
                                    </span>
                                </div>

                                <!-- Engagement Package Toggle -->
                                <div class="p-2.5 rounded-lg bg-purple-50/70 border border-purple-200/80 space-y-2">
                                    <div class="flex items-center justify-between">
                                        <span class="text-[11px] font-bold text-[#673DE6]">Exclusive Engagement Package</span>
                                        <input
                                            type="checkbox"
                                            v-model="form.isEngagementPackage"
                                            :disabled="isBookingFinalized"
                                            class="rounded text-[#673DE6] focus:ring-[#673DE6] disabled:opacity-50"
                                        />
                                    </div>
                                    <div v-if="form.isEngagementPackage" class="grid grid-cols-1 gap-2 pt-1">
                                        <label
                                            class="flex items-center justify-between p-2 rounded-lg border text-xs transition"
                                            :class="[
                                                form.engagementPackageType === 'swarnim' ? 'bg-purple-50/70 border-[#673DE6] text-[#673DE6] font-semibold' : 'bg-slate-50/60 border-slate-200 text-slate-700 hover:bg-slate-100',
                                                isBookingFinalized ? 'cursor-not-allowed pointer-events-none opacity-80' : 'cursor-pointer'
                                            ]"
                                        >
                                            <div class="flex items-center gap-2">
                                                <input
                                                    type="checkbox"
                                                    :checked="form.engagementPackageType === 'swarnim'"
                                                    :disabled="isBookingFinalized"
                                                    @change="form.engagementPackageType = form.engagementPackageType === 'swarnim' ? 'none' : 'swarnim'"
                                                    class="rounded text-[#673DE6] focus:ring-[#673DE6] disabled:opacity-50"
                                                />
                                                <div>
                                                    <div class="font-bold text-slate-900">Swarnim Hall (G) + Decor + DJ</div>
                                                    <div class="text-[10px] text-slate-500">Hall + Stage + Flowers + Full DJ Setup</div>
                                                </div>
                                            </div>
                                            <div class="font-mono font-bold text-[#673DE6] text-right">
                                                ₹{{ engagementPackageRates.swarnim.toLocaleString('en-IN') }}
                                            </div>
                                        </label>

                                        <label
                                            class="flex items-center justify-between p-2 rounded-lg border text-xs transition"
                                            :class="[
                                                form.engagementPackageType === 'swarnmahal' ? 'bg-purple-50/70 border-[#673DE6] text-[#673DE6] font-semibold' : 'bg-slate-50/60 border-slate-200 text-slate-700 hover:bg-slate-100',
                                                isBookingFinalized ? 'cursor-not-allowed pointer-events-none opacity-80' : 'cursor-pointer'
                                            ]"
                                        >
                                            <div class="flex items-center gap-2">
                                                <input
                                                    type="checkbox"
                                                    :checked="form.engagementPackageType === 'swarnmahal'"
                                                    :disabled="isBookingFinalized"
                                                    @change="form.engagementPackageType = form.engagementPackageType === 'swarnmahal' ? 'none' : 'swarnmahal'"
                                                    class="rounded text-[#673DE6] focus:ring-[#673DE6] disabled:opacity-50"
                                                />
                                                <div>
                                                    <div class="font-bold text-slate-900">Swarnmahal Hall (-1) + Decor + DJ</div>
                                                    <div class="text-[10px] text-slate-500">Basement Hall + Stage + Flowers + DJ Setup</div>
                                                </div>
                                            </div>
                                            <div class="font-mono font-bold text-[#673DE6] text-right">
                                                ₹{{ engagementPackageRates.swarnmahal.toLocaleString('en-IN') }}
                                            </div>
                                        </label>
                                    </div>
                                </div>

                                <!-- Standalone Venues List -->
                                <div v-if="!form.isEngagementPackage" class="space-y-1.5">
                                    <label
                                        v-for="venue in venueOptions"
                                        :key="venue.id"
                                        @click="toggleVenue(venue.id)"
                                        :class="[
                                            'flex items-center justify-between p-2 rounded-lg border text-xs transition',
                                            form.selectedVenues.includes(venue.id)
                                                ? 'bg-purple-50/70 border-[#673DE6] text-[#673DE6] font-semibold'
                                                : 'bg-slate-50/60 border-slate-200 text-slate-700 hover:bg-slate-100',
                                            isBookingFinalized ? 'cursor-not-allowed pointer-events-none opacity-80' : 'cursor-pointer'
                                        ]"
                                    >
                                        <div class="flex items-center gap-2">
                                            <input
                                                type="checkbox"
                                                :checked="form.selectedVenues.includes(venue.id)"
                                                :disabled="isBookingFinalized"
                                                class="rounded text-[#673DE6] focus:ring-[#673DE6] disabled:opacity-50"
                                            />
                                            <div>
                                                <div class="font-bold text-slate-900">{{ venue.name }}</div>
                                                <div class="text-[10px] text-slate-400">{{ venue.floor }}</div>
                                            </div>
                                        </div>
                                        <div class="font-mono font-bold text-slate-900">
                                            ₹{{ venue.price.toLocaleString('en-IN') }}
                                        </div>
                                    </label>
                                </div>
                            </div>

                            <!-- Guaranteed Pax & Meeting Switch -->
                            <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-3">
                                <div class="flex items-center justify-between border-b border-slate-100 pb-2">
                                    <h3 class="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                                        <User class="h-3.5 w-3.5 text-[#673DE6]" />
                                        Guaranteed Pax & Event Setup
                                    </h3>
                                </div>

                                <div>
                                    <label class="block text-[11px] font-bold text-slate-700 mb-1">
                                        Guaranteed Pax (Persons) *
                                    </label>
                                    <input
                                        v-model.number="form.paxGuaranteed"
                                        type="number"
                                        min="10"
                                        :disabled="isBookingFinalized"
                                        :class="[
                                            'w-full h-8.5 rounded-lg border border-slate-200 bg-slate-50/60 px-3 text-xs text-slate-900 focus:bg-white focus:border-[#673DE6] focus:outline-none transition font-bold',
                                            isBookingFinalized ? 'bg-slate-100! cursor-not-allowed select-none' : ''
                                        ]"
                                    />
                                </div>

                                <!-- Meeting Setup Toggle -->
                                <div class="p-2.5 rounded-lg bg-amber-50/70 border border-amber-200/80 space-y-1">
                                    <div class="flex items-center justify-between">
                                        <div>
                                            <span class="text-[11px] font-bold text-amber-900">Corporate Meeting Setup</span>
                                            <p class="text-[10px] text-amber-700">Auto-converts food menu rates & below-pax rules</p>
                                        </div>
                                        <input
                                            type="checkbox"
                                            v-model="form.isMeetingSetup"
                                            :disabled="isBookingFinalized"
                                            class="rounded text-amber-600 focus:ring-amber-500 disabled:opacity-50"
                                        />
                                    </div>
                                </div>

                                <!-- Rooms Allocation -->
                                <div class="pt-2 border-t border-slate-100 space-y-2">
                                    <div class="flex items-center justify-between">
                                        <span class="text-[11px] font-bold text-slate-700">Rooms Needed (@ ₹2,500/night)</span>
                                        <span class="font-mono text-xs font-bold text-purple-700">₹{{ roomsTotal.toLocaleString('en-IN') }}</span>
                                    </div>
                                    <div class="grid grid-cols-3 gap-2">
                                        <input
                                            v-model.number="form.roomsNeeded"
                                            type="number"
                                            min="0"
                                            :disabled="isBookingFinalized"
                                            placeholder="Rooms"
                                            :class="[
                                                'h-8 rounded-lg border border-slate-200 bg-slate-50 px-2 text-xs font-bold text-slate-900',
                                                isBookingFinalized ? 'bg-slate-100! cursor-not-allowed select-none' : ''
                                            ]"
                                        />
                                        <input
                                            v-model="form.roomArrival"
                                            type="time"
                                            title="Arrival Time"
                                            :disabled="isBookingFinalized"
                                            :class="[
                                                'h-8 rounded-lg border border-slate-200 bg-slate-50 px-2 text-[11px]',
                                                isBookingFinalized ? 'bg-slate-100! cursor-not-allowed select-none' : ''
                                            ]"
                                        />
                                        <input
                                            v-model="form.roomDeparture"
                                            type="time"
                                            title="Departure Time"
                                            :disabled="isBookingFinalized"
                                            :class="[
                                                'h-8 rounded-lg border border-slate-200 bg-slate-50 px-2 text-[11px]',
                                                isBookingFinalized ? 'bg-slate-100! cursor-not-allowed select-none' : ''
                                            ]"
                                        />
                                    </div>
                                </div>
                            </div>
                        </div>

                        <!-- COLUMN 2 (5 Cols): Fooding Engine & Docx Menu Catalog -->
                        <div class="lg:col-span-5 flex flex-col space-y-4">
                            <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-3 flex-1 flex flex-col">
                                <div class="flex items-center justify-between border-b border-slate-100 pb-2">
                                    <div class="flex items-center gap-1.5">
                                        <Utensils class="h-3.5 w-3.5 text-[#673DE6]" />
                                        <h3 class="text-xs font-bold text-slate-900">
                                            Fooding Package & Menu Tiers
                                        </h3>
                                    </div>
                                    <span class="font-mono text-xs font-bold text-purple-700">
                                        ₹{{ foodTotal.toLocaleString('en-IN') }}
                                    </span>
                                </div>

                                <!-- 3 Base Menu Tiers (@599 / @799 / @999) -->
                                <div class="grid grid-cols-3 gap-2">
                                    <button
                                        v-for="tier in BASE_MENU_TIERS"
                                        :key="tier"
                                        type="button"
                                        :disabled="isBookingFinalized"
                                        @click="form.menuRateTier = tier; activeMenuPreviewTier = tier"
                                        :class="[
                                            'p-2.5 rounded-xl border text-left transition flex flex-col justify-between',
                                            form.menuRateTier === tier
                                                ? 'bg-[#673DE6] text-white border-[#673DE6] shadow-xs'
                                                : 'bg-slate-50 border-slate-200 text-slate-800 hover:bg-slate-100',
                                            isBookingFinalized ? 'cursor-not-allowed pointer-events-none opacity-80' : 'cursor-pointer'
                                        ]"
                                    >
                                        <div class="text-[10px] font-medium" :class="form.menuRateTier === tier ? 'text-purple-200' : 'text-slate-400'">
                                            Tier Rate
                                        </div>
                                        <div class="font-mono text-base font-black">
                                            ₹{{ tier }}
                                        </div>
                                        <div class="text-[9px] truncate" :class="form.menuRateTier === tier ? 'text-purple-100' : 'text-slate-500'">
                                            {{ tier === 599 ? 'Veg Buffet' : tier === 799 ? 'Royal Deluxe' : 'Imperial' }}
                                        </div>
                                    </button>
                                </div>

                                <!-- Meeting Rate Conversion Alert -->
                                <div v-if="form.isMeetingSetup" class="p-2 rounded-lg bg-purple-50 border border-purple-200 text-[11px] flex items-center justify-between text-[#673DE6] font-bold">
                                    <span>Meeting Conversion Active:</span>
                                    <span>Base ₹{{ form.menuRateTier }} ➔ Effective <strong class="text-sm font-black font-mono">₹{{ effectiveMenuRate }}</strong> / Pax</span>
                                </div>

                                <!-- Special Servings & Breakfast Addons -->
                                <div class="pt-2 border-t border-slate-100 space-y-2">
                                    <div class="flex items-center justify-between">
                                        <span class="text-[11px] font-bold text-slate-700">Special Servings & Breakfast Addons</span>
                                        <span class="font-mono text-xs font-bold text-purple-700">
                                            ₹{{ extraFoodingTotal.toLocaleString('en-IN') }}
                                        </span>
                                    </div>
                                    <div class="grid grid-cols-2 gap-2">
                                        <div class="p-2 rounded-lg bg-slate-50 border border-slate-200">
                                            <div class="flex justify-between items-center mb-1">
                                                <span class="text-[10px] font-bold text-slate-700">Engagement Bf (@₹340)</span>
                                                <span class="font-mono text-[10px] text-purple-700">₹{{ ((form.engagementBreakfastPax || 0) * FOODING_RATES.engagementBreakfast).toLocaleString('en-IN') }}</span>
                                            </div>
                                            <input
                                                v-model.number="form.engagementBreakfastPax"
                                                type="number"
                                                min="0"
                                                :disabled="isBookingFinalized"
                                                placeholder="Pax count"
                                                :class="[
                                                    'w-full h-7 rounded border border-slate-200 px-2 text-xs font-bold',
                                                    isBookingFinalized ? 'bg-slate-100! cursor-not-allowed select-none' : ''
                                                ]"
                                            />
                                        </div>

                                        <div class="p-2 rounded-lg bg-slate-50 border border-slate-200">
                                            <div class="flex justify-between items-center mb-1">
                                                <span class="text-[10px] font-bold text-slate-700">Breakfast (@₹350)</span>
                                                <span class="font-mono text-[10px] text-purple-700">₹{{ ((form.regularBreakfastPax || 0) * FOODING_RATES.regularBreakfast).toLocaleString('en-IN') }}</span>
                                            </div>
                                            <input
                                                v-model.number="form.regularBreakfastPax"
                                                type="number"
                                                min="0"
                                                :disabled="isBookingFinalized"
                                                placeholder="Pax count"
                                                :class="[
                                                    'w-full h-7 rounded border border-slate-200 px-2 text-xs font-bold',
                                                    isBookingFinalized ? 'bg-slate-100! cursor-not-allowed select-none' : ''
                                                ]"
                                            />
                                        </div>

                                        <div class="p-2 rounded-lg bg-slate-50 border border-slate-200">
                                            <div class="flex justify-between items-center mb-1">
                                                <span class="text-[10px] font-bold text-slate-700">Baina Box (@₹350)</span>
                                                <span class="font-mono text-[10px] text-purple-700">₹{{ ((form.bainaBoxes || 0) * FOODING_RATES.bainaBox).toLocaleString('en-IN') }}</span>
                                            </div>
                                            <input
                                                v-model.number="form.bainaBoxes"
                                                type="number"
                                                min="0"
                                                :disabled="isBookingFinalized"
                                                placeholder="Box count"
                                                :class="[
                                                    'w-full h-7 rounded border border-slate-200 px-2 text-xs font-bold',
                                                    isBookingFinalized ? 'bg-slate-100! cursor-not-allowed select-none' : ''
                                                ]"
                                            />
                                        </div>

                                        <div class="p-2 rounded-lg bg-slate-50 border border-slate-200">
                                            <div class="flex justify-between items-center mb-1">
                                                <span class="text-[10px] font-bold text-slate-700">Hi Tea (@₹200)</span>
                                                <span class="font-mono text-[10px] text-purple-700">₹{{ ((form.hiTeaPax || 0) * FOODING_RATES.hiTea).toLocaleString('en-IN') }}</span>
                                            </div>
                                            <input
                                                v-model.number="form.hiTeaPax"
                                                type="number"
                                                min="0"
                                                :disabled="isBookingFinalized"
                                                placeholder="Pax count"
                                                :class="[
                                                    'w-full h-7 rounded border border-slate-200 px-2 text-xs font-bold',
                                                    isBookingFinalized ? 'bg-slate-100! cursor-not-allowed select-none' : ''
                                                ]"
                                            />
                                        </div>

                                        <div class="p-2 rounded-lg bg-slate-50 border border-slate-200 col-span-2">
                                            <div class="flex justify-between items-center mb-1">
                                                <span class="text-[10px] font-bold text-slate-700">Mandap Servings (@₹60)</span>
                                                <span class="font-mono text-[10px] text-purple-700">₹{{ ((form.mandapServingsPax || 0) * FOODING_RATES.mandapServing).toLocaleString('en-IN') }}</span>
                                            </div>
                                            <input
                                                v-model.number="form.mandapServingsPax"
                                                type="number"
                                                min="0"
                                                :disabled="isBookingFinalized"
                                                placeholder="Pax count"
                                                :class="[
                                                    'w-full h-7 rounded border border-slate-200 px-2 text-xs font-bold',
                                                    isBookingFinalized ? 'bg-slate-100! cursor-not-allowed select-none' : ''
                                                ]"
                                            />
                                        </div>
                                    </div>
                                </div>

                                <!-- Official Docx Menu Selection Panel (Interactive Checkboxes for Manager) -->
                                <div class="pt-2 border-t border-slate-100 flex-1 flex flex-col min-h-0">
                                    <div class="flex items-center justify-between mb-2">
                                        <div class="flex items-center gap-2">
                                            <span class="text-xs font-bold text-slate-900">
                                                Catering Courses & Dish Selection
                                            </span>
                                            <span class="text-[10px] text-purple-700 bg-purple-50 px-1.5 py-0.5 rounded font-bold border border-purple-200">
                                                Tier ₹{{ effectiveMenuRate }}
                                            </span>
                                            <span v-if="form.isQuotationMode" class="text-[10px] bg-purple-100 text-purple-900 px-2 py-0.5 rounded font-black border border-purple-300 flex items-center gap-1">
                                                <Sparkles class="h-3 w-3 text-purple-600" />
                                                QUOTATION MODE
                                            </span>
                                        </div>
                                        <div class="flex items-center gap-2">
                                            <span v-if="form.isQuotationMode" class="text-[10px] font-mono font-bold text-purple-800 bg-purple-50 px-2 py-0.5 rounded border border-purple-200">
                                                All {{ totalCatalogItemsCount }} Food Items Displayed
                                            </span>
                                            <span v-else class="text-[10px] font-mono font-bold text-purple-700">
                                                {{ form.selectedMenuCatalogItems?.length || 0 }} Dishes Selected
                                            </span>
                                            <button
                                                type="button"
                                                @click="setQuotationMode(!form.isQuotationMode)"
                                                :disabled="isBookingFinalized"
                                                class="px-2 py-0.5 rounded text-[10.5px] font-bold border transition cursor-pointer"
                                                :class="[
                                                    form.isQuotationMode ? 'bg-purple-100 text-purple-900 border-purple-300 hover:bg-purple-200' : 'bg-slate-100 text-slate-700 border-slate-300 hover:bg-slate-200',
                                                    isBookingFinalized ? 'opacity-60 cursor-not-allowed pointer-events-none' : ''
                                                ]"
                                            >
                                                {{ form.isQuotationMode ? '🎯 Pick Dishes' : '📋 Quotation Mode' }}
                                            </button>
                                        </div>
                                    </div>

                                    <!-- Quotation Mode Banner -->
                                    <div v-if="form.isQuotationMode" class="p-2.5 rounded-lg bg-gradient-to-r from-purple-50 via-indigo-50 to-purple-50 border border-purple-200 text-xs flex items-center justify-between gap-2 mb-2 shadow-2xs">
                                        <div class="flex items-center gap-2 text-purple-950">
                                            <Sparkles class="h-4 w-4 text-purple-600 shrink-0" />
                                            <div>
                                                <span class="font-bold text-purple-900">Quotation Mode Active:</span>
                                                <span class="text-purple-800 ml-1">Kuch select nahi rahega — proposal quotation me catalog ke sabhi {{ totalCatalogItemsCount }} food items display honge.</span>
                                            </div>
                                        </div>
                                        <span class="shrink-0 text-[10px] font-mono font-bold bg-white text-purple-900 px-2 py-0.5 rounded border border-purple-300">
                                            0 Required / Open Quota
                                        </span>
                                    </div>

                                    <!-- Full-Height Expandable Scrollable Course Container (No Empty Gap) -->
                                    <div class="flex-1 min-h-[460px] max-h-[660px] overflow-y-auto p-2.5 rounded-lg bg-slate-50/80 border border-slate-200 text-[11px] space-y-3 custom-scrollbar">
                                        <div
                                            v-for="course in allCoursesList"
                                            :key="course.key"
                                            class="p-2 rounded bg-white border border-slate-200/80 shadow-2xs"
                                        >
                                            <div class="flex items-center justify-between font-bold text-slate-900 pb-1 mb-1.5 border-b border-slate-100">
                                                <span class="flex items-center gap-1.5">
                                                    <span>{{ course.icon }}</span>
                                                    <span>{{ course.label }}</span>
                                                </span>
                                                <!-- Quotation Mode Badge vs Selection Badge -->
                                                <span
                                                    v-if="form.isQuotationMode"
                                                    class="text-[9.5px] font-bold px-2 py-0.5 rounded bg-purple-50 text-purple-800 border border-purple-200 font-mono"
                                                >
                                                    All {{ course.items.length }} Offered • Quota: {{ course.count }}
                                                </span>
                                                <span
                                                    v-else
                                                    class="text-[9.5px] font-bold px-1.5 py-0.5 rounded transition font-mono"
                                                    :class="isCategoryFull(course.items, course.count) ? 'bg-emerald-100 text-emerald-800 border border-emerald-300 font-black' : 'bg-purple-50 text-purple-700'"
                                                >
                                                    {{ getCategorySelectedCount(course.items) }}/{{ course.count }} {{ isCategoryFull(course.items, course.count) ? 'Max' : 'Picked' }}
                                                </span>
                                            </div>

                                            <!-- Quotation Mode: All food items displayed cleanly with purple bullets -->
                                            <div v-if="form.isQuotationMode" class="grid grid-cols-2 gap-1 text-[10.5px]">
                                                <div
                                                    v-for="item in course.items"
                                                    :key="item"
                                                    class="flex items-center gap-1.5 py-0.5 text-slate-800"
                                                >
                                                    <span class="h-1.5 w-1.5 rounded-full bg-purple-600 shrink-0"></span>
                                                    <span class="truncate font-medium text-slate-800">{{ item }}</span>
                                                </div>
                                            </div>

                                            <!-- Confirmed Selection Mode: Interactive Checkboxes -->
                                            <div v-else class="grid grid-cols-2 gap-1 text-[10.5px]">
                                                <label
                                                    v-for="item in course.items"
                                                    :key="item"
                                                    :class="['flex items-center gap-1.5 select-none', (!isItemSelected(item) && isCategoryFull(course.items, course.count)) ? 'cursor-not-allowed opacity-60' : 'cursor-pointer']"
                                                >
                                                    <input
                                                        type="checkbox"
                                                        :checked="isItemSelected(item)"
                                                        @change="toggleMenuItem(item, course.items, course.count)"
                                                        :disabled="!isItemSelected(item) && isCategoryFull(course.items, course.count)"
                                                        class="rounded text-[#673DE6] focus:ring-[#673DE6] h-3 w-3 disabled:opacity-40 cursor-pointer"
                                                    />
                                                    <span :class="isItemSelected(item) ? 'font-bold text-slate-900' : 'text-slate-600'" class="truncate">{{ item }}</span>
                                                </label>
                                            </div>
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>

                        <!-- COLUMN 3 (3 Cols): Decor Packages, AV & Realtime Totals -->
                        <div class="lg:col-span-3 space-y-4">
                            <!-- Decor & AV Setup -->
                            <div class="bg-white p-4 rounded-xl border border-slate-200 shadow-2xs space-y-3">
                                <div class="flex items-center justify-between border-b border-slate-100 pb-2">
                                    <h3 class="text-xs font-bold text-slate-900 flex items-center gap-1.5">
                                        <Sparkles class="h-3.5 w-3.5 text-[#673DE6]" />
                                        Decoration & AV Setup
                                    </h3>
                                    <span class="font-mono text-xs font-bold text-purple-700">
                                        ₹{{ decorAvTotal.toLocaleString('en-IN') }}
                                    </span>
                                </div>

                                <!-- Curated Decor Packages -->
                                <div v-if="!form.isEngagementPackage" class="space-y-1.5">
                                    <label class="block text-[10px] font-bold text-slate-500 uppercase">Decor Package</label>
                                    <div class="space-y-1.5">
                                        <label
                                            class="flex items-center justify-between p-2 rounded-lg border text-xs transition"
                                            :class="[
                                                form.decorPackageType === 'standard' ? 'bg-purple-50/70 border-[#673DE6] text-[#673DE6] font-semibold' : 'bg-slate-50/60 border-slate-200 text-slate-700 hover:bg-slate-100',
                                                isBookingFinalized ? 'cursor-not-allowed pointer-events-none opacity-80' : 'cursor-pointer'
                                            ]"
                                        >
                                            <div class="flex items-center gap-2">
                                                <input
                                                    type="checkbox"
                                                    :checked="form.decorPackageType === 'standard'"
                                                    :disabled="isBookingFinalized"
                                                    @change="form.decorPackageType = form.decorPackageType === 'standard' ? 'none' : 'standard'"
                                                    class="rounded text-[#673DE6] focus:ring-[#673DE6] disabled:opacity-50"
                                                />
                                                <div>
                                                    <div class="font-bold text-slate-900">Standard Event Decor</div>
                                                    <div class="text-[10px] text-slate-500">DJ, Stage, Flower, Entrance, Selfie</div>
                                                </div>
                                            </div>
                                            <div class="font-mono font-bold text-slate-900">
                                                ₹30,000
                                            </div>
                                        </label>

                                        <label
                                            class="flex items-center justify-between p-2 rounded-lg border text-xs transition"
                                            :class="[
                                                form.decorPackageType === 'wedding' ? 'bg-purple-50/70 border-[#673DE6] text-[#673DE6] font-semibold' : 'bg-slate-50/60 border-slate-200 text-slate-700 hover:bg-slate-100',
                                                isBookingFinalized ? 'cursor-not-allowed pointer-events-none opacity-80' : 'cursor-pointer'
                                            ]"
                                        >
                                            <div class="flex items-center gap-2">
                                                <input
                                                    type="checkbox"
                                                    :checked="form.decorPackageType === 'wedding'"
                                                    :disabled="isBookingFinalized"
                                                    @change="form.decorPackageType = form.decorPackageType === 'wedding' ? 'none' : 'wedding'"
                                                    class="rounded text-[#673DE6] focus:ring-[#673DE6] disabled:opacity-50"
                                                />
                                                <div>
                                                    <div class="font-bold text-slate-900">Premium Wedding Decor</div>
                                                    <div class="text-[10px] text-slate-500">Walkway, Side Gardening, Dual DJ & Mandap</div>
                                                </div>
                                            </div>
                                            <div class="font-mono font-bold text-slate-900">
                                                ₹{{ decorPackageRates.wedding.toLocaleString('en-IN') }}
                                            </div>
                                        </label>

                                        <label
                                            class="flex items-center justify-between p-2 rounded-lg border text-xs transition"
                                            :class="[
                                                form.decorPackageType === 'grand' ? 'bg-purple-50/70 border-[#673DE6] text-[#673DE6] font-semibold' : 'bg-slate-50/60 border-slate-200 text-slate-700 hover:bg-slate-100',
                                                isBookingFinalized ? 'cursor-not-allowed pointer-events-none opacity-80' : 'cursor-pointer'
                                            ]"
                                        >
                                            <div class="flex items-center gap-2">
                                                <input
                                                    type="checkbox"
                                                    :checked="form.decorPackageType === 'grand'"
                                                    :disabled="isBookingFinalized"
                                                    @change="form.decorPackageType = form.decorPackageType === 'grand' ? 'none' : 'grand'"
                                                    class="rounded text-[#673DE6] focus:ring-[#673DE6] disabled:opacity-50"
                                                />
                                                <div>
                                                    <div class="font-bold text-slate-900">Premium Grand Theme</div>
                                                    <div class="text-[10px] text-slate-500">Light, Tent, Flowers, Theme Stage, Speaker, Fooding</div>
                                                </div>
                                            </div>
                                            <div class="font-mono font-bold text-slate-900">
                                                ₹{{ decorPackageRates.grand.toLocaleString('en-IN') }}
                                            </div>
                                        </label>
                                    </div>
                                </div>

                                <!-- AV Setup Checklist -->
                                <div class="pt-2 border-t border-slate-100 space-y-1.5">
                                    <label class="block text-[10px] font-bold text-slate-500 uppercase">Audio / Visual Addons</label>
                                    <label class="flex items-center justify-between p-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs" :class="isBookingFinalized ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'">
                                        <span class="flex items-center gap-1.5">
                                            <input type="checkbox" v-model="form.soundMicSetup" :disabled="isBookingFinalized" class="rounded text-[#673DE6] disabled:opacity-50" />
                                            Sound & Mic Setup
                                        </span>
                                        <span class="font-mono font-bold text-slate-700">₹{{ AV_RATES.soundMic.toLocaleString('en-IN') }}</span>
                                    </label>

                                    <label class="flex items-center justify-between p-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs" :class="isBookingFinalized ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'">
                                        <span class="flex items-center gap-1.5">
                                            <input type="checkbox" v-model="form.projectorSetup" :disabled="isBookingFinalized" class="rounded text-[#673DE6] disabled:opacity-50" />
                                            Projector & Screen
                                        </span>
                                        <span class="font-mono font-bold text-slate-700">₹{{ AV_RATES.projector.toLocaleString('en-IN') }}</span>
                                    </label>

                                    <label class="flex items-center justify-between p-1.5 rounded-lg bg-slate-50 border border-slate-200 text-xs" :class="isBookingFinalized ? 'cursor-not-allowed opacity-70' : 'cursor-pointer'">
                                        <span class="flex items-center gap-1.5">
                                            <input type="checkbox" v-model="form.ledWallSetup" :disabled="isBookingFinalized" class="rounded text-[#673DE6] disabled:opacity-50" />
                                            LED Video Wall
                                        </span>
                                        <span class="font-mono font-bold text-slate-700">₹{{ AV_RATES.ledWall.toLocaleString('en-IN') }}</span>
                                    </label>
                                </div>
                            </div>

                            <!-- Live Baseline Costing & Manager Discount Formulation Card -->
                            <div class="bg-slate-900 text-white p-4 sm:p-5 rounded-xl shadow-md space-y-3 font-sans">
                                <div class="flex items-center justify-between">
                                    <div class="text-[10px] font-bold tracking-wider uppercase text-slate-400">
                                        Live Cost Formulation
                                    </div>
                                    <span class="text-[10px] font-mono text-purple-300 bg-purple-950/80 px-2 py-0.5 rounded border border-purple-800 font-bold">
                                        Manager Costing Engine
                                    </span>
                                </div>
                                <div class="space-y-1 text-xs border-b border-slate-800 pb-2 font-mono">
                                    <div class="flex justify-between"><span>Fooding:</span> <span>₹{{ foodTotal.toLocaleString('en-IN') }}</span></div>
                                    <div class="flex justify-between"><span>Venue(s):</span> <span>₹{{ venueTotal.toLocaleString('en-IN') }}</span></div>
                                    <div class="flex justify-between"><span>Rooms:</span> <span>₹{{ roomsTotal.toLocaleString('en-IN') }}</span></div>
                                    <div class="flex justify-between"><span>Decor & AV:</span> <span>₹{{ decorAvTotal.toLocaleString('en-IN') }}</span></div>
                                    <div v-if="extraFoodingTotal > 0" class="flex justify-between"><span>Extra Servings:</span> <span>₹{{ extraFoodingTotal.toLocaleString('en-IN') }}</span></div>
                                    <div v-if="paxRules.meetingSurcharge > 0" class="flex justify-between text-amber-300"><span>Meeting Surcharge:</span> <span>₹{{ paxRules.meetingSurcharge.toLocaleString('en-IN') }}</span></div>
                                </div>

                                <!-- Subtotal & 18% Tax Lines -->
                                <div class="space-y-1 text-xs font-mono border-b border-slate-800 pb-2">
                                    <div class="flex items-baseline justify-between text-slate-300">
                                        <span>Subtotal (Base Bill):</span>
                                        <span class="font-bold">₹{{ subtotalAmount.toLocaleString('en-IN') }}</span>
                                    </div>
                                    <div class="flex items-baseline justify-between text-indigo-300 font-bold">
                                        <span>GST / Applicable Tax (18%):</span>
                                        <span>+₹{{ taxAmount.toLocaleString('en-IN') }}</span>
                                    </div>
                                </div>

                                <div class="flex items-baseline justify-between">
                                    <span class="text-xs font-bold text-slate-200">Gross Baseline (Incl. 18% Tax):</span>
                                    <span class="text-base font-black font-mono text-slate-100">
                                        ₹{{ totalGrossAmount.toLocaleString('en-IN') }}
                                    </span>
                                </div>

                                <!-- Manager Discount Slider (Always in ₹ numbers, not %) -->
                                <div class="p-2.5 rounded-lg bg-slate-800/90 border border-slate-700 space-y-2">
                                    <div class="flex items-center justify-between text-xs">
                                        <span class="text-amber-400 font-bold flex items-center gap-1">
                                            <Sliders class="h-3 w-3" />
                                            <span>Discount (Max ₹{{ (isMdOrSuperAdmin ? discountLimitHarshit : discountLimitManager).toLocaleString('en-IN') }}):</span>
                                        </span>
                                        <span class="font-mono font-bold text-amber-300">
                                            -₹{{ calculatedDiscountAmount.toLocaleString('en-IN') }}
                                        </span>
                                    </div>

                                    <input
                                        type="range"
                                        min="0"
                                        :max="maxDiscountPercentAllowed"
                                        step="0.5"
                                        :disabled="isBookingFinalized"
                                        :value="calculatedDiscountPercent"
                                        @input="setDiscountFromPercent(Number(($event.target as HTMLInputElement).value))"
                                        :class="[
                                            'w-full h-2 bg-slate-700 rounded-lg appearance-none accent-[#673DE6]',
                                            isBookingFinalized ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                                        ]"
                                    />

                                    <div class="flex items-center justify-between text-[10px] font-mono text-slate-400">
                                        <span>₹0</span>
                                        <div class="flex items-center gap-1 flex-wrap justify-center">
                                            <button
                                                v-for="p in (isMdOrSuperAdmin ? [0, 5, 7, 10] : [0, 3, 5])"
                                                :key="p"
                                                type="button"
                                                :disabled="isBookingFinalized"
                                                @click="setDiscountFromPercent(p)"
                                                :class="[
                                                    'px-1.5 py-0.5 rounded text-[9.5px] font-bold transition',
                                                    calculatedDiscountPercent === p ? 'bg-[#673DE6] text-white' : 'bg-slate-700 text-slate-300 hover:bg-slate-600',
                                                    isBookingFinalized ? 'opacity-50 cursor-not-allowed pointer-events-none' : 'cursor-pointer'
                                                ]"
                                            >
                                                ₹{{ Math.round((totalGrossAmount * p) / 100).toLocaleString('en-IN') }}
                                            </button>
                                        </div>
                                        <span>Mgr: ₹{{ discountLimitManager.toLocaleString('en-IN') }}</span>
                                    </div>
                                </div>

                                <!-- Net Final Amount -->
                                <div class="pt-2 border-t border-slate-800 flex items-baseline justify-between">
                                    <span class="text-xs font-black text-emerald-400 uppercase tracking-wide">Net Final Amount:</span>
                                    <span class="text-xl font-black font-mono text-emerald-400">
                                        ₹{{ netPayableAmount.toLocaleString('en-IN') }}
                                    </span>
                                </div>

                                <!-- Advance Payment Input Option for Manager -->
                                <div class="p-2.5 rounded-lg bg-slate-800/90 border border-slate-700 space-y-2">
                                    <div class="flex items-center justify-between text-xs">
                                        <span class="text-emerald-300 font-bold flex items-center gap-1">
                                            <Receipt class="h-3.5 w-3.5" />
                                            <span>Advance Payment Received (₹):</span>
                                        </span>
                                        <div class="flex items-center gap-1">
                                            <span class="text-xs text-slate-400 font-mono">₹</span>
                                            <input
                                                v-model.number="form.amountPaid"
                                                type="number"
                                                min="0"
                                                placeholder="0"
                                                :disabled="isBookingFinalized"
                                                @input="handleStep2AdvanceChange"
                                                :class="[
                                                    'w-28 h-7 rounded border border-slate-600 bg-slate-900 px-2 text-xs font-mono font-bold text-emerald-300 focus:border-emerald-400 focus:outline-none',
                                                    isBookingFinalized ? 'bg-slate-800! text-slate-400! cursor-not-allowed select-none' : ''
                                                ]"
                                            />
                                        </div>
                                    </div>
                                    <div class="grid grid-cols-2 gap-2 text-[11px]">
                                        <div>
                                            <label class="text-[10px] text-slate-400 block mb-0.5 font-bold">Payment Mode</label>
                                            <select
                                                v-model="form.paymentMode"
                                                :disabled="isBookingFinalized"
                                                @change="handleStep2AdvanceChange"
                                                :class="[
                                                    'w-full h-7 rounded border border-slate-600 bg-slate-900 px-1.5 text-[11px] text-slate-200 focus:outline-none',
                                                    isBookingFinalized ? 'bg-slate-800! text-slate-400! cursor-not-allowed pointer-events-none' : ''
                                                ]"
                                            >
                                                <option value="Cash">Cash</option>
                                                <option value="UPI / QR">UPI / QR</option>
                                                <option value="Bank Transfer">Bank Transfer</option>
                                                <option value="Card">Card</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label class="text-[10px] text-slate-400 block mb-0.5 font-bold">Receipt Date</label>
                                            <input
                                                v-model="form.paymentDate"
                                                type="text"
                                                :disabled="isBookingFinalized"
                                                @input="handleStep2AdvanceChange"
                                                placeholder="e.g. 16 Sep 2026"
                                                :class="[
                                                    'w-full h-7 rounded border border-slate-600 bg-slate-900 px-1.5 text-[11px] text-slate-200 focus:outline-none font-mono',
                                                    isBookingFinalized ? 'bg-slate-800! text-slate-400! cursor-not-allowed select-none' : ''
                                                ]"
                                            />
                                        </div>
                                    </div>
                                </div>

                                <!-- Balance Due on Event Day -->
                                <div class="pt-1.5 border-t border-slate-800 flex items-baseline justify-between">
                                    <span class="text-xs font-bold text-rose-400 uppercase tracking-wide">Balance Due on Event Day:</span>
                                    <span class="text-lg font-black font-mono text-rose-400">
                                        ₹{{ balanceDueAmount.toLocaleString('en-IN') }}
                                    </span>
                                </div>
                            </div>
                        </div>

                    </div>
                </div>

                <!-- ------------------------------------------------- -->
                <!-- STEP 3: TIERED APPROVAL & DISCOUNT (₹ FIRST)      -->
                <!-- ------------------------------------------------- -->
                <div v-if="currentStep === 3 && userRole !== 'reception'" class="space-y-4 animate-in fade-in duration-150 w-full px-1 sm:px-2">
                    <!-- Compact Summary Strip (Clean & Lightweight) -->
                    <div class="bg-white border border-slate-200/90 rounded-xl px-4 py-2.5 shadow-2xs flex flex-wrap items-center justify-between gap-3 text-xs">
                        <div class="flex items-center gap-2 sm:gap-3">
                            <span class="font-mono font-bold text-[#673DE6] bg-purple-50 px-2 py-0.5 rounded border border-purple-200">#{{ form.voucherNo }}</span>
                            <span class="font-bold text-slate-800">{{ form.guestName }}</span>
                            <span class="text-slate-400 text-[11px]">• {{ form.eventType }} ({{ form.paxGuaranteed }} Pax)</span>
                        </div>
                        <div class="flex items-center gap-3 sm:gap-4 font-mono text-[11.5px]">
                            <div>
                                <span class="text-slate-400 text-[10.5px]">Gross:</span>
                                <strong class="text-slate-800 font-bold ml-1">₹{{ totalGrossAmount.toLocaleString('en-IN') }}</strong>
                            </div>
                            <div v-if="calculatedDiscountAmount > 0">
                                <span class="text-amber-500 text-[10.5px]">Disc:</span>
                                <strong class="text-amber-700 font-bold ml-1">-₹{{ calculatedDiscountAmount.toLocaleString('en-IN') }}</strong>
                            </div>
                            <div>
                                <span class="text-slate-400 text-[10.5px]">Net:</span>
                                <strong class="text-emerald-700 font-black ml-1 text-xs sm:text-sm">₹{{ netPayableAmount.toLocaleString('en-IN') }}</strong>
                            </div>
                            <div>
                                <span class="text-slate-400 text-[10.5px]">Balance:</span>
                                <strong class="text-rose-600 font-black ml-1 text-xs sm:text-sm">₹{{ balanceDueAmount.toLocaleString('en-IN') }}</strong>
                            </div>
                            <span class="rounded-full px-2.5 py-0.5 text-[10px] font-bold border shrink-0" :class="authorityLevel.badgeClass">
                                {{ authorityLevel.title }}
                            </span>
                        </div>
                    </div>

                    <!-- Full Booking Specifications Overview (Read-Only Finalized Contract Data) -->
                    <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4">
                        <div class="flex items-center justify-between border-b border-slate-100 pb-3">
                            <div class="flex items-center gap-2">
                                <div class="h-8 w-8 rounded-lg bg-purple-50 text-[#673DE6] flex items-center justify-center">
                                    <FileText class="h-4 w-4" />
                                </div>
                                <div>
                                    <h4 class="text-xs sm:text-sm font-bold text-slate-900">
                                        Official Event Booking Specifications (Finalized Contract Data)
                                    </h4>
                                    <p class="text-[11px] text-slate-500">
                                        Voucher #{{ form.voucherNo }} • Slip Date: {{ form.inquiryDate }} • Status: {{ form.status === 'approved_md' ? '✅ Confirmed & Booked' : '⏳ Awaiting Final Seal' }}
                                    </p>
                                </div>
                            </div>
                            <span class="text-xs font-mono font-bold px-2.5 py-1 rounded bg-slate-100 text-slate-700 border border-slate-200">
                                Finalized Specs (Read-Only)
                            </span>
                        </div>

                        <div class="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                            <!-- Col 1: Host & Event Profile -->
                            <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                                <div class="font-bold text-slate-900 flex items-center gap-1.5 pb-1.5 border-b border-slate-200">
                                    <User class="h-3.5 w-3.5 text-[#673DE6]" />
                                    <span>Client / Host Profile</span>
                                </div>
                                <div class="space-y-1.5 text-[11.5px]">
                                    <div class="flex justify-between"><span class="text-slate-500">Host Name:</span> <strong class="text-slate-900">{{ form.guestName }}</strong></div>
                                    <div class="flex justify-between"><span class="text-slate-500">Primary Phone:</span> <strong class="font-mono text-slate-900">{{ form.phonePrimary }}</strong></div>
                                    <div v-if="form.phoneSecondary" class="flex justify-between"><span class="text-slate-500">Alt Phone:</span> <span class="font-mono text-slate-700">{{ form.phoneSecondary }}</span></div>
                                    <div v-if="form.email" class="flex justify-between"><span class="text-slate-500">Email:</span> <span class="text-slate-700 truncate max-w-[150px]">{{ form.email }}</span></div>
                                    <div v-if="form.address" class="flex justify-between"><span class="text-slate-500">Address:</span> <span class="text-slate-700 truncate max-w-[150px]">{{ form.address }}</span></div>
                                    <div class="flex justify-between pt-1 border-t border-slate-200/80"><span class="text-slate-500">Event Type:</span> <strong class="text-[#673DE6]">{{ form.eventType }}</strong></div>
                                    <div class="flex justify-between"><span class="text-slate-500">Function Dates:</span> <span class="font-mono font-bold text-slate-800">{{ form.functionDateFrom || 'TBD' }} to {{ form.functionDateTo || 'TBD' }}</span></div>
                                    <div class="flex justify-between"><span class="text-slate-500">Timings:</span> <span class="font-mono text-slate-700">{{ form.timeFrom || '10:00 AM' }} - {{ form.timeTo || '11:00 PM' }}</span></div>
                                    <div class="flex justify-between"><span class="text-slate-500">Guaranteed Pax:</span> <strong class="text-slate-900 font-mono">{{ form.paxGuaranteed }} Guests</strong></div>
                                </div>
                            </div>

                            <!-- Col 2: Venues, Rooms & Decor -->
                            <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                                <div class="font-bold text-slate-900 flex items-center gap-1.5 pb-1.5 border-b border-slate-200">
                                    <Building2 class="h-3.5 w-3.5 text-[#673DE6]" />
                                    <span>Halls, Rooms & Ambience</span>
                                </div>
                                <div class="space-y-1.5 text-[11.5px]">
                                    <div>
                                        <span class="text-slate-500 block mb-1">Reserved Venues:</span>
                                        <div class="flex flex-wrap gap-1">
                                            <span
                                                v-for="v in selectedVenuesDetailed"
                                                :key="v.name"
                                                class="px-2 py-0.5 rounded-md text-[10px] font-bold bg-purple-100 text-purple-800 border border-purple-200"
                                            >
                                                {{ v.name }}
                                            </span>
                                            <span v-if="selectedVenuesDetailed.length === 0" class="text-slate-400 italic">No halls selected</span>
                                        </div>
                                    </div>
                                    <div class="flex justify-between pt-1 border-t border-slate-200/80"><span class="text-slate-500">Total Venue Cost:</span> <strong class="font-mono text-slate-900">₹{{ venueTotal.toLocaleString('en-IN') }}</strong></div>
                                    <div class="flex justify-between"><span class="text-slate-500">Rooms Needed:</span> <span class="font-mono text-slate-900">{{ form.roomsNeeded || 0 }} Rooms (@ ₹{{ form.roomRate || 2500 }})</span></div>
                                    <div class="flex justify-between"><span class="text-slate-500">Total Rooms Cost:</span> <strong class="font-mono text-slate-900">₹{{ roomsTotal.toLocaleString('en-IN') }}</strong></div>
                                    <div class="flex justify-between"><span class="text-slate-500">Decor Package:</span> <strong class="capitalize text-slate-900">{{ form.decorPackageType }}</strong></div>
                                    <div class="flex justify-between">
                                        <span class="text-slate-500">Audio-Visual:</span>
                                        <span class="font-medium text-slate-800">
                                            {{ [form.soundMicSetup ? 'Sound/Mic' : '', form.projectorSetup ? 'Projector' : '', form.ledWallSetup ? 'LED Wall' : ''].filter(Boolean).join(', ') || 'None' }}
                                        </span>
                                    </div>
                                    <div class="flex justify-between"><span class="text-slate-500">Total Decor & AV:</span> <strong class="font-mono text-slate-900">₹{{ decorAvTotal.toLocaleString('en-IN') }}</strong></div>
                                </div>
                            </div>

                            <!-- Col 3: Catering & Financial Subtotal -->
                            <div class="p-3.5 rounded-xl bg-slate-50 border border-slate-200 space-y-2">
                                <div class="font-bold text-slate-900 flex items-center gap-1.5 pb-1.5 border-b border-slate-200">
                                    <Utensils class="h-3.5 w-3.5 text-[#673DE6]" />
                                    <span>Catering & Financial Subtotal</span>
                                </div>
                                <div class="space-y-1.5 text-[11.5px]">
                                    <div class="flex justify-between"><span class="text-slate-500">Catering Tier:</span> <strong class="text-[#673DE6]">₹{{ effectiveMenuRate }}/plate</strong></div>
                                    <div class="flex justify-between"><span class="text-slate-500">Catalog Mode:</span> <span class="font-bold text-purple-700">{{ form.isQuotationMode ? 'Quotation Mode' : 'Confirmed Items' }}</span></div>
                                    <div class="flex justify-between"><span class="text-slate-500">Food Base ({{ form.paxGuaranteed }} Pax):</span> <strong class="font-mono text-slate-900">₹{{ foodTotal.toLocaleString('en-IN') }}</strong></div>
                                    <div v-if="extraFoodingTotal > 0" class="flex justify-between"><span class="text-slate-500">Extra Servings:</span> <strong class="font-mono text-slate-900">₹{{ extraFoodingTotal.toLocaleString('en-IN') }}</strong></div>
                                    <div class="flex justify-between pt-1 border-t border-slate-200/80"><span class="text-slate-600 font-bold">Subtotal (Excl. Tax):</span> <strong class="font-mono text-slate-900">₹{{ subtotalAmount.toLocaleString('en-IN') }}</strong></div>
                                    <div class="flex justify-between text-indigo-700 font-bold"><span>GST / Tax (18%):</span> <span class="font-mono">+₹{{ taxAmount.toLocaleString('en-IN') }}</span></div>
                                    <div class="flex justify-between pt-1 border-t border-slate-200 font-black text-slate-900"><span>Gross Baseline (with Tax):</span> <span class="font-mono">₹{{ totalGrossAmount.toLocaleString('en-IN') }}</span></div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <!-- Interactive Discount Matrix Controller: Currency-First (Always in ₹ Numbers, Not %) -->
                    <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4">
                        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-100 pb-3">
                            <div class="flex items-center gap-2">
                                <div class="h-8 w-8 rounded-lg bg-purple-50 text-[#673DE6] flex items-center justify-center">
                                    <Sliders class="h-4 w-4" />
                                </div>
                                <div>
                                    <div class="flex items-center gap-2">
                                        <h4 class="text-xs sm:text-sm font-bold text-slate-900">
                                            Tiered Discount Controller (Always in ₹ Numbers)
                                        </h4>
                                        <span v-if="isBookingFinalized" class="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-amber-100 text-amber-900 border border-amber-300">
                                            🔒 Locked (Booking Finalized)
                                        </span>
                                    </div>
                                    <p class="text-[11px] text-slate-500">
                                        {{ isBookingFinalized
                                            ? 'Contract is sealed. Discount structure cannot be altered.'
                                            : (isMdOrSuperAdmin
                                                ? `Manager Max: ₹${discountLimitManager.toLocaleString('en-IN')} • GM Max: ₹${discountLimitGM.toLocaleString('en-IN')} • Harshit's Call Compulsory Above (Max ₹${discountLimitHarshit.toLocaleString('en-IN')})`
                                                : `Banquet Manager Authority: Max ₹${discountLimitManager.toLocaleString('en-IN')}`)
                                        }}
                                    </p>
                                </div>
                            </div>

                            <!-- Discount Input Direct in Rupees -->
                            <div class="flex items-center gap-2 flex-wrap">
                                <div
                                    class="flex items-center gap-1 border border-slate-300 rounded-lg px-2 py-1 transition"
                                    :class="isBookingFinalized ? 'bg-slate-100 opacity-60 cursor-not-allowed' : 'bg-slate-50'"
                                >
                                    <span class="text-xs font-bold text-slate-500">₹</span>
                                    <input
                                        type="number"
                                        :value="form.discountRupees"
                                        :disabled="isBookingFinalized"
                                        @input="setDiscountFromAmount(Number(($event.target as HTMLInputElement).value))"
                                        placeholder="Discount in ₹"
                                        class="w-28 text-xs font-bold text-slate-900 bg-transparent focus:outline-none font-mono disabled:cursor-not-allowed"
                                    />
                                </div>
                                <span class="text-xs text-slate-400">or</span>
                                <!-- Quick Amount Buttons (No % shown) -->
                                <div class="flex items-center gap-1 flex-wrap">
                                    <button
                                        v-for="pct in (isMdOrSuperAdmin ? [0, 5, 7, 10] : [0, 3, 5])"
                                        :key="pct"
                                        type="button"
                                        :disabled="isBookingFinalized"
                                        @click="setDiscountFromPercent(pct)"
                                        :class="[
                                            'h-7 px-2 rounded-lg text-xs font-bold transition font-mono',
                                            isBookingFinalized ? 'cursor-not-allowed opacity-50' : 'cursor-pointer',
                                            calculatedDiscountPercent === pct
                                                ? 'bg-[#673DE6] text-white'
                                                : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                                        ]"
                                    >
                                        ₹{{ Math.round((totalGrossAmount * pct) / 100).toLocaleString('en-IN') }}
                                    </button>
                                </div>
                            </div>
                        </div>

                        <!-- The Range Slider with Currency Labels (No % shown) -->
                        <div class="py-2">
                            <div class="flex items-center justify-between mb-2">
                                <span class="text-xs font-bold text-slate-700">
                                    Current Discount Amount:
                                    <strong class="text-emerald-700 text-base font-black font-mono">
                                        ₹{{ calculatedDiscountAmount.toLocaleString('en-IN') }}
                                    </strong>
                                </span>
                                <span class="text-xs font-semibold" :class="authorityLevel.isWarning ? 'text-amber-700' : 'text-slate-600'">
                                    Sign-off: <strong>{{ authorityLevel.title }}</strong>
                                </span>
                            </div>

                            <input
                                type="range"
                                min="0"
                                :max="maxDiscountPercentAllowed"
                                step="0.5"
                                :value="calculatedDiscountPercent"
                                :disabled="isBookingFinalized"
                                @input="setDiscountFromPercent(Number(($event.target as HTMLInputElement).value))"
                                class="w-full h-2.5 bg-slate-200 rounded-lg appearance-none accent-[#673DE6]"
                                :class="isBookingFinalized ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'"
                            />

                            <!-- Tier Range Indicators (Always in ₹ Numbers, Not %) -->
                            <div class="grid grid-cols-2 sm:grid-cols-4 text-[10px] text-slate-500 pt-2 font-mono gap-1">
                                <div>₹0 (Standard)</div>
                                <div class="text-center text-emerald-700 font-bold">Manager Max: ₹{{ discountLimitManager.toLocaleString('en-IN') }}</div>
                                <div v-if="isMdOrSuperAdmin" class="text-center text-blue-700 font-bold">GM Max: ₹{{ discountLimitGM.toLocaleString('en-IN') }}</div>
                                <div v-if="isMdOrSuperAdmin" class="text-right text-amber-700 font-bold">Harshit Max: ₹{{ discountLimitHarshit.toLocaleString('en-IN') }}</div>
                            </div>
                        </div>
                    </div>

                    <!-- Advance Payment Installments Log (Multi-Installments with Timestamps) -->
                    <div class="bg-white p-5 rounded-xl border border-slate-200 shadow-2xs space-y-4">
                        <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
                            <div class="flex items-center gap-2">
                                <div class="h-8 w-8 rounded-lg bg-emerald-50 text-emerald-700 flex items-center justify-center">
                                    <Receipt class="h-4 w-4" />
                                </div>
                                <div>
                                    <h4 class="text-xs sm:text-sm font-bold text-slate-900">
                                        Advance Payment Installments Log
                                    </h4>
                                    <p class="text-[11px] text-slate-500">
                                        Track multiple advance deposits with date, time stamp & receipt records
                                    </p>
                                </div>
                            </div>

                            <!-- Summary Badges -->
                            <div class="flex items-center gap-2 font-mono">
                                <div class="px-2.5 py-1 rounded-lg bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-bold">
                                    Total Paid: ₹{{ form.amountPaid.toLocaleString('en-IN') }}
                                </div>
                                <div class="px-2.5 py-1 rounded-lg bg-rose-50 text-rose-800 border border-rose-200 text-xs font-bold">
                                    Balance Due: ₹{{ balanceDueAmount.toLocaleString('en-IN') }}
                                </div>
                            </div>
                        </div>

                        <!-- Installments History Table -->
                        <div v-if="form.paymentInstallments && form.paymentInstallments.length > 0" class="overflow-x-auto rounded-lg border border-slate-200">
                            <table class="w-full text-xs text-left">
                                <thead class="bg-slate-50 text-slate-700 font-bold border-b border-slate-200 uppercase text-[10px]">
                                    <tr>
                                        <th class="py-2.5 px-3">#</th>
                                        <th class="py-2.5 px-3">Date & Timestamp</th>
                                        <th class="py-2.5 px-3">Payment Mode</th>
                                        <th class="py-2.5 px-3 text-right">Amount (₹)</th>
                                        <th class="py-2.5 px-3">Notes / Ref</th>
                                        <th class="py-2.5 px-3">Recorded By</th>
                                        <th class="py-2.5 px-3 text-center">Action</th>
                                    </tr>
                                </thead>
                                <tbody class="divide-y divide-slate-100 font-mono">
                                    <tr v-for="(inst, idx) in form.paymentInstallments" :key="inst.id || idx" class="hover:bg-slate-50/80 transition">
                                        <td class="py-2.5 px-3 text-slate-400 font-bold">{{ idx + 1 }}</td>
                                        <td class="py-2.5 px-3 text-slate-800 font-medium">{{ inst.timestamp || inst.paymentDate }}</td>
                                        <td class="py-2.5 px-3 font-sans">
                                            <span class="px-2 py-0.5 rounded text-[10px] font-bold bg-slate-100 text-slate-700 border border-slate-200">
                                                {{ inst.paymentMode }}
                                            </span>
                                        </td>
                                        <td class="py-2.5 px-3 text-right font-black text-emerald-700">
                                            ₹{{ Number(inst.amount).toLocaleString('en-IN') }}
                                        </td>
                                        <td class="py-2.5 px-3 font-sans text-slate-600">{{ inst.note || '---' }}</td>
                                        <td class="py-2.5 px-3 font-sans text-slate-500 text-[11px]">{{ inst.recordedBy || 'Staff' }}</td>
                                        <td class="py-2.5 px-3 text-center font-sans">
                                            <button
                                                type="button"
                                                @click="handleRemoveInstallment(inst.id)"
                                                class="p-1 rounded text-rose-500 hover:text-rose-700 hover:bg-rose-50 cursor-pointer transition"
                                                title="Delete Installment Record"
                                            >
                                                <Trash2 class="h-3.5 w-3.5" />
                                            </button>
                                        </td>
                                    </tr>
                                </tbody>
                            </table>
                        </div>
                        <div v-else class="p-4 text-center bg-slate-50/80 rounded-lg border border-dashed border-slate-300 text-xs text-slate-500">
                            No advance payment installments recorded yet. Add an installment below.
                        </div>

                        <!-- Add New Installment Form -->
                        <div class="p-3.5 bg-slate-50/80 rounded-xl border border-slate-200 space-y-3">
                            <div class="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                                <PlusCircle class="h-4 w-4 text-emerald-600" />
                                <span>+ Record Advance Payment Installment</span>
                            </div>
                            <div class="grid grid-cols-1 sm:grid-cols-4 gap-2.5 text-xs">
                                <div>
                                    <label class="block text-[10.5px] font-bold text-slate-600 mb-1">Amount (₹) *</label>
                                    <input
                                        v-model.number="newInstallmentAmount"
                                        type="number"
                                        min="1"
                                        placeholder="e.g. 50000"
                                        class="w-full h-8.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-mono font-bold text-slate-900 focus:outline-none focus:border-[#673DE6]"
                                    />
                                </div>
                                <div>
                                    <label class="block text-[10.5px] font-bold text-slate-600 mb-1">Payment Mode</label>
                                    <select
                                        v-model="newInstallmentMode"
                                        class="w-full h-8.5 rounded-lg border border-slate-300 bg-white px-2 text-xs text-slate-900 focus:outline-none focus:border-[#673DE6]"
                                    >
                                        <option value="Cash">Cash</option>
                                        <option value="UPI / QR">UPI / QR</option>
                                        <option value="Bank Transfer">Bank Transfer / NEFT</option>
                                        <option value="Card">Credit / Debit Card</option>
                                    </select>
                                </div>
                                <div>
                                    <label class="block text-[10.5px] font-bold text-slate-600 mb-1">Date & Time Stamp</label>
                                    <input
                                        v-model="newInstallmentTimestamp"
                                        type="text"
                                        placeholder="e.g. 16 Sep 2026, 04:30 PM"
                                        class="w-full h-8.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs font-mono text-slate-900 focus:outline-none focus:border-[#673DE6]"
                                    />
                                </div>
                                <div>
                                    <label class="block text-[10.5px] font-bold text-slate-600 mb-1">Notes / Transaction Ref</label>
                                    <input
                                        v-model="newInstallmentNote"
                                        type="text"
                                        placeholder="e.g. UPI Ref #59283 / Desk Cash"
                                        class="w-full h-8.5 rounded-lg border border-slate-300 bg-white px-2.5 text-xs text-slate-900 focus:outline-none focus:border-[#673DE6]"
                                    />
                                </div>
                            </div>
                            <div class="flex justify-end">
                                <button
                                    type="button"
                                    @click="handleAddInstallment"
                                    class="h-8 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                                >
                                    <Plus class="h-3.5 w-3.5" />
                                    <span>Record Installment Receipt</span>
                                </button>
                            </div>
                        </div>

                        <!-- Sign & Finalize Seal Button -->
                        <div class="pt-2 border-t border-slate-100">
                            <button
                                type="button"
                                :disabled="isBookingFinalized"
                                @click="approveByAuthority"
                                class="w-full h-9 rounded-lg text-white font-bold text-xs flex items-center justify-center gap-1.5 transition shadow-xs"
                                :class="isBookingFinalized ? 'bg-emerald-600 opacity-90 cursor-not-allowed' : (form.status === 'approved_md' ? 'bg-emerald-600' : 'bg-[#673DE6] hover:bg-[#5832D0] cursor-pointer')"
                            >
                                <ShieldCheck class="h-4 w-4" />
                                <span>{{ isBookingFinalized ? '✅ Officially Authorized & Booking Contract Sealed' : '👑 Sign & Officially Approve Booking Contract' }}</span>
                            </button>
                        </div>
                    </div>
                </div>

                <!-- Step 3 Restricted Fallback (if reception somehow targets Step 3) -->
                <div v-else-if="currentStep === 3 && userRole === 'reception'" class="p-8 text-center bg-white rounded-2xl border border-amber-200 max-w-lg mx-auto my-8 space-y-3 shadow-xs">
                    <div class="h-12 w-12 rounded-full bg-amber-100 text-amber-700 flex items-center justify-center mx-auto text-xl font-bold">
                        🔒
                    </div>
                    <h3 class="text-sm font-bold text-slate-900">Step 3 Restricted to Banquet Manager & Executive Authority</h3>
                    <p class="text-xs text-slate-600 leading-relaxed">
                        Receptionists are limited to Step 1 Intake. Please contact Banquet Manager or MD / Super Admin for Step 3 bookings.
                    </p>
                </div>

            </div>

            <!-- ===================================================== -->
            <!-- MODAL FOOTER: ACTION BUTTONS                          -->
            <!-- ===================================================== -->
            <div class="shrink-0 bg-white border-t border-slate-200 px-4 sm:px-6 py-3 flex items-center justify-between">
                <div>
                    <button
                        v-if="currentStep > 1"
                        type="button"
                        @click="prevStep"
                        class="h-8 px-3 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-bold transition flex items-center gap-1"
                    >
                        <ArrowLeft class="h-3.5 w-3.5" />
                        <span>Previous</span>
                    </button>
                </div>

                <div class="flex items-center gap-2">
                    <button
                        v-if="userRole !== 'reception'"
                        type="button"
                        @click="showPrintPreview = true"
                        class="h-8 px-3 rounded-lg border border-purple-200 bg-purple-50 text-[#673DE6] hover:bg-purple-100 text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                    >
                        <Printer class="h-3.5 w-3.5" />
                        <span>Print Voucher (#{{ form.voucherNo }})</span>
                    </button>

                    <!-- Replaced Download PDF with Mark as Booked for Manager -->
                    <button
                        v-if="userRole === 'manager' && !isBookingFinalized"
                        type="button"
                        @click="markAsBookedByManager"
                        class="h-8 px-3.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-xs"
                        title="Mark Event as Officially Booked & Confirmed"
                    >
                        <CheckCircle2 class="h-3.5 w-3.5" />
                        <span>Mark as Booked</span>
                    </button>

                    <!-- PDF download available for MD & Super Admin -->
                    <button
                        v-else-if="userRole !== 'reception'"
                        type="button"
                        @click="handleDownloadPdf"
                        :disabled="isPdfDownloading"
                        class="h-8 px-3 rounded-lg border border-emerald-300 bg-emerald-50 text-emerald-700 hover:bg-emerald-600 hover:text-white text-xs font-bold transition flex items-center gap-1.5 disabled:opacity-60 disabled:cursor-wait cursor-pointer"
                    >
                        <Loader2 v-if="isPdfDownloading" class="h-3.5 w-3.5 animate-spin" />
                        <Download v-else class="h-3.5 w-3.5" />
                        <span>{{ isPdfDownloading ? 'Generating…' : 'Download PDF' }}</span>
                    </button>

                    <!-- Save & Exit / Save Menu Changes -->
                    <button
                        v-if="!isBookingFinalized"
                        type="button"
                        @click="saveAndClose"
                        class="h-8 px-3 rounded-lg border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-bold transition cursor-pointer"
                    >
                        Save & Exit Draft
                    </button>
                    <button
                        v-else
                        type="button"
                        @click="saveAndClose"
                        class="h-8 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                        title="Save updated catering menu and close"
                    >
                        <CheckCircle2 class="h-3.5 w-3.5" />
                        <span>💾 Save Menu Changes</span>
                    </button>

                    <!-- Reception Action -->
                    <template v-if="userRole === 'reception'">
                        <button
                            type="button"
                            @click="submitReceptionStep1"
                            class="h-8 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs"
                        >
                            <CheckCircle2 class="h-3.5 w-3.5" />
                            <span>Save & Forward to Banquet Manager</span>
                        </button>
                    </template>

                    <!-- Manager Actions -->
                    <template v-else-if="userRole === 'manager'">
                        <button
                            v-if="currentStep === 1"
                            type="button"
                            @click="nextStep"
                            class="h-8 px-4 rounded-lg bg-[#673DE6] hover:bg-[#5832D0] text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                        >
                            <span>Next: Manager Costing (Step 2)</span>
                            <ArrowRight class="h-3.5 w-3.5" />
                        </button>
                        <button
                            v-else-if="currentStep === 2"
                            type="button"
                            @click="nextStep"
                            class="h-8 px-4 rounded-lg bg-[#673DE6] hover:bg-[#5832D0] text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                        >
                            <span>Next: Final Booking & Advances (Step 3)</span>
                            <ArrowRight class="h-3.5 w-3.5" />
                        </button>
                        <button
                            v-else-if="!isBookingFinalized"
                            type="button"
                            @click="markAsBookedByManager"
                            class="h-8 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                        >
                            <CheckCircle2 class="h-3.5 w-3.5" />
                            <span>Confirm & Finalize Booking</span>
                        </button>
                    </template>

                    <!-- MD / Super Authority Actions -->
                    <template v-else>
                        <button
                            v-if="isMdOrSuperAdmin && initialInquiry"
                            type="button"
                            @click="$emit('delete', { ...form }); $emit('close')"
                            class="h-8 px-3 rounded-lg border border-rose-300 bg-rose-50 text-rose-700 hover:bg-rose-600 hover:text-white text-xs font-bold transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
                            title="MD / Super Admin: Permanently Delete Inquiry"
                        >
                            <Trash2 class="h-3.5 w-3.5" />
                            <span>Delete Inquiry</span>
                        </button>
                        <button
                            v-if="currentStep < 3"
                            type="button"
                            @click="nextStep"
                            class="h-8 px-4 rounded-lg bg-[#673DE6] hover:bg-[#5832D0] text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                        >
                            <span>Next Step</span>
                            <ArrowRight class="h-3.5 w-3.5" />
                        </button>
                        <button
                            v-else-if="!isBookingFinalized"
                            type="button"
                            @click="submitMdFinalize"
                            class="h-8 px-4 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                        >
                            <CheckCircle2 class="h-3.5 w-3.5" />
                            <span>👑 MD / Super Admin Final Approve & Freeze</span>
                        </button>
                    </template>
                </div>
            </div>

            <!-- ===================================================== -->
            <!-- PRINTABLE VOUCHER MODAL OVERLAY (Invoice + Package + Menu) -->
            <!-- ===================================================== -->
            <div
                v-if="showPrintPreview"
                class="fixed inset-0 z-60 bg-slate-900/80 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
            >
                <div class="relative w-full max-w-4xl bg-white rounded-2xl shadow-2xl p-4 sm:p-6 text-slate-900 border border-slate-300 print:border-none print:shadow-none print:p-0 my-auto max-h-[95vh] overflow-y-auto custom-scrollbar">
                    <!-- Close & Action Bar in Preview (Hidden during print) -->
                    <div class="flex items-center justify-between pb-3 mb-3 border-b border-slate-200 print:hidden sticky top-0 bg-white z-10">
                        <div class="flex items-center gap-2">
                            <span class="text-xs font-black text-slate-900 tracking-tight uppercase">Banquet Booking Voucher & Full Contract Dossier</span>
                            <span class="rounded-full bg-purple-100 text-[#673DE6] text-[10px] font-bold px-2 py-0.5 border border-purple-200">#{{ form.voucherNo }}</span>
                        </div>
                        <div class="flex items-center gap-2">
                            <button
                                type="button"
                                @click="triggerPrint"
                                class="h-8 px-4 rounded-lg bg-[#673DE6] text-white text-xs font-bold flex items-center gap-1.5 hover:bg-[#5832D0] shadow-xs transition"
                            >
                                <Printer class="h-3.5 w-3.5" />
                                <span>Print Full Voucher (Invoice + Inclusions + Menu)</span>
                            </button>
                            <button
                                type="button"
                                @click="handleDownloadPdf"
                                :disabled="isPdfDownloading"
                                class="h-8 px-3 rounded-lg bg-emerald-600 text-white text-xs font-bold flex items-center gap-1.5 hover:bg-emerald-700 shadow-xs transition disabled:opacity-60 disabled:cursor-wait"
                            >
                                <Loader2 v-if="isPdfDownloading" class="h-3.5 w-3.5 animate-spin" />
                                <Download v-else class="h-3.5 w-3.5" />
                                <span>{{ isPdfDownloading ? 'Generating PDF…' : 'Download PDF' }}</span>
                            </button>
                            <button
                                type="button"
                                @click="showPrintPreview = false"
                                class="h-8 w-8 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 flex items-center justify-center transition"
                            >
                                <X class="h-4 w-4" />
                            </button>
                        </div>
                    </div>

                    <!-- COMPLETE 2-PAGE LUXURY EXECUTIVE DOSSIER -->
                    <div id="printable-voucher" class="bg-white text-slate-900 text-[11px] font-sans">
                        
                        <!-- ========================================================= -->
                        <!-- PAGE 1: COMMERCIAL CONTRACT & INFRASTRUCTURE LOGISTICS   -->
                        <!-- ========================================================= -->
                        <div class="print-page page-1 bg-white p-4 print:p-0 border border-slate-300 print:border-none rounded-xl print:rounded-none space-y-2.5" style="page-break-after: always; break-after: page; page-break-inside: avoid; break-inside: avoid;">
                            <!-- Top Regal Letterhead -->
                            <div class="flex items-start justify-between border-b-2 border-slate-900 pb-2">
                                <div class="flex items-center gap-3.5">
                                    <img src="/images/logo-dark.png" alt="Senani Hotel Pleasant View" class="h-12 w-auto object-contain" />
                                    <div class="border-l-2 border-amber-600/40 pl-3">
                                        <div class="text-sm font-serif font-black tracking-wider text-slate-950 uppercase">Hotel Pleasant View</div>
                                        <div class="text-xs font-bold text-amber-900 tracking-wide">BANQUET & CONVENTION CONTRACT DOSSIER</div>
                                        <div class="text-[10.5px] text-slate-600 font-medium">A Premium Hospitality Unit of Senani Group • Civil Lines, Raebareli, UP</div>
                                        <div class="text-[10.5px] text-slate-500 font-mono">GSTIN: 09AAAAA0000A1Z5 • 24x7 Executive Front Desk</div>
                                    </div>
                                </div>
                                <div class="text-right text-[10.5px] leading-tight text-slate-700 bg-slate-50 border border-slate-200 rounded p-2">
                                    <div class="font-bold text-slate-900 pb-0.5 border-b border-slate-200 mb-0.5">HELPLINE & BOOKING DESK</div>
                                    <div class="font-mono">RECEPTION: <span class="font-bold text-slate-900">+91 9794152222</span></div>
                                    <div class="font-mono">MANAGER: <span class="font-bold text-slate-900">+91 9794152223</span></div>
                                    <div class="font-mono">MD OFFICE: <span class="font-bold text-slate-900">+91 9794152224</span></div>
                                    <div class="font-mono">SALES: <span class="font-bold text-slate-900">+91 9794152225</span></div>
                                </div>
                            </div>

                            <!-- Booking Reference Strip -->
                            <div class="flex items-center justify-between py-1.5 px-3 bg-slate-900 text-white rounded-lg font-medium text-xs">
                                <div class="flex items-center gap-1.5">
                                    <span class="text-amber-400 font-bold">VOUCHER NO:</span>
                                    <span class="font-mono font-black text-white text-sm">#{{ form.voucherNo }}</span>
                                </div>
                                <div class="text-[10.5px] font-mono uppercase px-2.5 py-0.5 rounded bg-slate-800 text-amber-300 border border-slate-700 font-bold">
                                    {{ form.isQuotationMode ? 'OFFICIAL BANQUET QUOTATION PROPOSAL' : (form.status === 'approved_md' ? 'OFFICIAL BOOKING CONFIRMATION' : 'PROVISIONAL INQUIRY') }}
                                </div>
                                <div class="flex items-center gap-1.5">
                                    <span class="text-slate-300">DATE:</span>
                                    <span class="font-mono font-bold text-white">{{ form.inquiryDate }}</span>
                                </div>
                            </div>

                            <!-- Client & Event Matrix (Clean Grid) -->
                            <div class="p-2.5 bg-slate-50/80 border border-slate-200 rounded-lg text-[11.5px] space-y-1.5">
                                <div class="grid grid-cols-2 gap-x-4 gap-y-1">
                                    <div class="flex">
                                        <span class="w-28 font-bold text-slate-600">Client / Host:</span>
                                        <span class="font-black text-slate-950">{{ form.guestName }}</span>
                                    </div>
                                    <div class="flex">
                                        <span class="w-28 font-bold text-slate-600">Contact Number:</span>
                                        <span class="font-mono font-bold text-slate-900">{{ form.phonePrimary }}</span>
                                        <span v-if="form.phoneSecondary" class="font-mono ml-2 text-slate-600">, {{ form.phoneSecondary }}</span>
                                    </div>
                                </div>
                                <div class="flex">
                                    <span class="w-28 font-bold text-slate-600">Address:</span>
                                    <span class="text-slate-800">{{ form.address || 'Civil Lines, Raebareli' }}</span>
                                </div>
                                <div class="grid grid-cols-2 gap-x-4 gap-y-1 pt-1 border-t border-slate-200/70">
                                    <div>
                                        <span class="w-28 inline-block font-bold text-slate-600">Function Date:</span>
                                        <span class="font-bold text-slate-900">{{ form.functionDateFrom }}</span>
                                        <span v-if="form.functionDateTo && form.functionDateTo !== form.functionDateFrom"> to <span class="font-bold text-slate-900">{{ form.functionDateTo }}</span></span>
                                    </div>
                                    <div>
                                        <span class="font-bold text-slate-600">Timing Slot:</span>
                                        <span class="font-semibold text-slate-900 ml-1.5">{{ form.timeFrom }} to {{ form.timeTo }}</span>
                                    </div>
                                </div>
                                <div class="grid grid-cols-2 gap-x-4 gap-y-1">
                                    <div>
                                        <span class="w-28 inline-block font-bold text-slate-600">Event Type:</span>
                                        <span class="font-bold text-amber-900">{{ form.eventType }}</span>
                                    </div>
                                    <div>
                                        <span class="font-bold text-slate-600">Catering Tier:</span>
                                        <span class="font-bold text-slate-900 ml-1.5">{{ effectiveMenuRate > 0 ? ('₹' + effectiveMenuRate + '/plate (' + currentMenuCatalog.title + ')') : 'Pending Manager Costing' }}</span>
                                    </div>
                                </div>
                                <div class="grid grid-cols-2 gap-x-4 gap-y-1">
                                    <div>
                                        <span class="w-28 inline-block font-bold text-slate-600">Guaranteed Pax:</span>
                                        <span class="font-black text-slate-950">{{ form.paxGuaranteed }} Persons</span>
                                    </div>
                                    <div>
                                        <span class="font-bold text-slate-600">Allocated Area:</span>
                                        <span v-if="form.isEngagementPackage" class="font-bold text-amber-900 ml-1.5">Engagement Package ({{ form.engagementPackageType.toUpperCase() }})</span>
                                        <span v-else class="font-bold text-slate-900 ml-1.5">{{ form.selectedVenues && form.selectedVenues.length > 0 ? form.selectedVenues.map(v => v.toUpperCase()).join(', ') : 'Pending Allocation' }}</span>
                                    </div>
                                </div>
                                <div class="grid grid-cols-2 gap-x-4 gap-y-1">
                                    <div>
                                        <span class="w-28 inline-block font-bold text-slate-600">Rooms Allotted:</span>
                                        <span class="font-bold text-slate-900">{{ form.roomsNeeded }} Executive AC Rooms</span>
                                        <span class="text-slate-500 text-[10.5px] ml-1">(@ ₹{{ form.roomRate || 2500 }}/night)</span>
                                    </div>
                                    <div>
                                        <span class="font-bold text-slate-600">Room Stay:</span>
                                        <span class="text-slate-800 ml-1.5">{{ form.roomArrival && form.roomDeparture ? (form.roomArrival + ' to ' + form.roomDeparture) : 'N/A' }}</span>
                                    </div>
                                </div>
                            </div>

                            <!-- Commercial Billing & Settlement Breakdown -->
                            <div class="border border-slate-300 rounded-lg overflow-hidden bg-white">
                                <div class="bg-slate-100 px-3 py-1.5 border-b border-slate-300 flex items-center justify-between font-bold text-[11.5px] text-slate-900">
                                    <span>COMMERCIAL INVOICE BREAKDOWN</span>
                                    <span class="text-[10.5px] font-mono text-slate-500 font-normal">All amounts in INR</span>
                                </div>
                                <div class="p-2.5 space-y-1 font-mono text-[11.5px]">
                                    <div class="flex justify-between text-slate-700">
                                        <span>Catering Buffet ({{ form.paxGuaranteed }} Pax × ₹{{ effectiveMenuRate }}):</span>
                                        <span class="font-bold">₹{{ foodTotal.toLocaleString('en-IN') }}</span>
                                    </div>
                                    <div v-if="extraFoodingTotal > 0" class="flex justify-between text-slate-700">
                                        <span>Extra Ritual Servings & Breakfast Add-ons:</span>
                                        <span class="font-bold">₹{{ extraFoodingTotal.toLocaleString('en-IN') }}</span>
                                    </div>
                                    <div v-if="venueTotal > 0" class="flex justify-between text-slate-700">
                                        <span>Banquet Hall & Allocated Spaces:</span>
                                        <span class="font-bold">₹{{ venueTotal.toLocaleString('en-IN') }}</span>
                                    </div>
                                    <div v-if="roomsTotal > 0" class="flex justify-between text-slate-700">
                                        <span>Executive Room Stays ({{ form.roomsNeeded }} Rooms):</span>
                                        <span class="font-bold">₹{{ roomsTotal.toLocaleString('en-IN') }}</span>
                                    </div>
                                    <div v-if="decorAvTotal > 0" class="flex justify-between text-slate-700">
                                        <span>Stage Backdrop, Floral Ambience & AV Setup:</span>
                                        <span class="font-bold">₹{{ decorAvTotal.toLocaleString('en-IN') }}</span>
                                    </div>
                                    <div v-if="otherAddonsTotal > 0" class="flex justify-between text-slate-700">
                                        <span>Meeting Pax Surcharge / Specialized Add-ons:</span>
                                        <span class="font-bold">₹{{ otherAddonsTotal.toLocaleString('en-IN') }}</span>
                                    </div>

                                    <!-- Subtotal & 18% Tax Lines -->
                                    <div class="flex justify-between font-bold border-t border-slate-200 pt-1 text-slate-700">
                                        <span>Subtotal (Base Services):</span>
                                        <span>₹{{ subtotalAmount.toLocaleString('en-IN') }}</span>
                                    </div>
                                    <div class="flex justify-between text-indigo-900 font-bold">
                                        <span>GST / Applicable Taxes (18%):</span>
                                        <span>+ ₹{{ taxAmount.toLocaleString('en-IN') }}</span>
                                    </div>

                                    <!-- Total Estimated Baseline -->
                                    <div class="flex justify-between font-black border-t border-slate-300 pt-1 text-slate-900">
                                        <span>Gross Total (Incl. 18% Tax):</span>
                                        <span>₹{{ totalGrossAmount.toLocaleString('en-IN') }}</span>
                                    </div>

                                    <!-- Management Concession (if any, always tell amount in numbers not in %) -->
                                    <div v-if="calculatedDiscountAmount > 0" class="flex justify-between text-emerald-800 font-bold">
                                        <span>Authorized Management Concession:</span>
                                        <span>- ₹{{ calculatedDiscountAmount.toLocaleString('en-IN') }}</span>
                                    </div>

                                    <!-- Net Contract Amount (Clean Highlighted Box, No Negative Margins) -->
                                    <div class="flex justify-between font-black text-xs border border-slate-700 py-1.5 px-2.5 rounded bg-amber-50 text-slate-950 mt-1">
                                        <span class="uppercase tracking-wide">Net Contract Amount:</span>
                                        <span class="font-black text-sm">₹{{ netPayableAmount.toLocaleString('en-IN') }}</span>
                                    </div>

                                    <div class="flex justify-between text-slate-800 pt-1">
                                        <span>Advance Token Received:</span>
                                        <span class="font-bold text-slate-950">₹{{ form.amountPaid.toLocaleString('en-IN') }} (Mode: {{ form.paymentMode }})</span>
                                    </div>
                                    <div class="flex justify-between font-black text-[11.5px] text-rose-700 border-t border-slate-200 pt-1">
                                        <span>Balance Due on Event Day:</span>
                                        <span>₹{{ balanceDueAmount.toLocaleString('en-IN') }}</span>
                                    </div>
                                </div>
                            </div>

                            <!-- Package Inclusions & Infrastructure Logistics Grid -->
                            <div class="border border-slate-300 rounded-lg overflow-hidden bg-white">
                                <div class="bg-slate-100 px-3 py-1.5 border-b border-slate-300 flex items-center justify-between font-bold text-[11.5px] text-slate-900">
                                    <span>PACKAGE INCLUSIONS & INFRASTRUCTURE LOGISTICS</span>
                                    <span class="text-[10.5px] font-mono text-slate-500 font-normal">Hotel Venue Specifications</span>
                                </div>
                                <div class="p-2 grid grid-cols-2 gap-2 text-[11px]">
                                    <!-- Box 1 -->
                                    <div class="p-2 rounded bg-slate-50 border border-slate-200">
                                        <div class="font-bold text-slate-900 border-b border-slate-200 pb-1 mb-1 flex justify-between">
                                            <span>1. Allocated Halls & Spaces</span>
                                            <span class="font-mono font-bold text-slate-900">₹{{ venueTotal.toLocaleString('en-IN') }}</span>
                                        </div>
                                        <div class="text-slate-700 space-y-0.5">
                                            <div v-for="venue in selectedVenuesDetailed" :key="venue.name">• {{ venue.name }} (₹{{ venue.price.toLocaleString('en-IN') }})</div>
                                            <div class="text-[10px] text-slate-500">Min Pax: {{ paxRules.minPax }} • Max: {{ paxRules.maxPax }}</div>
                                        </div>
                                    </div>
                                    <!-- Box 2 -->
                                    <div class="p-2 rounded bg-slate-50 border border-slate-200">
                                        <div class="font-bold text-slate-900 border-b border-slate-200 pb-1 mb-1 flex justify-between">
                                            <span>2. Executive Deluxe Rooms</span>
                                            <span class="font-mono font-bold text-slate-900">₹{{ roomsTotal.toLocaleString('en-IN') }}</span>
                                        </div>
                                        <div class="text-slate-700 space-y-0.5">
                                            <div>• {{ form.roomsNeeded }} AC Rooms (@ ₹{{ form.roomRate || 2500 }}/night)</div>
                                            <div class="text-[10px] text-slate-500">Stay: {{ form.roomArrival }} to {{ form.roomDeparture }} • 24/7 Hot Water</div>
                                        </div>
                                    </div>
                                    <!-- Box 3 -->
                                    <div class="p-2 rounded bg-slate-50 border border-slate-200">
                                        <div class="font-bold text-slate-900 border-b border-slate-200 pb-1 mb-1 flex justify-between">
                                            <span>3. Stage & Theme Decor</span>
                                            <span class="font-mono font-bold text-slate-900" v-if="selectedDecorDetails">₹{{ selectedDecorDetails.price.toLocaleString('en-IN') }}</span>
                                            <span class="text-slate-500 font-normal" v-else>Included</span>
                                        </div>
                                        <div class="text-slate-700 text-[10.5px]">
                                            <div v-if="selectedDecorDetails" class="font-semibold text-slate-900">{{ selectedDecorDetails.name }}: {{ selectedDecorDetails.inclusions }}</div>
                                            <div v-else>Stage backdrop, VIP sofa seating, red carpet & lighting.</div>
                                        </div>
                                    </div>
                                    <!-- Box 4 -->
                                    <div class="p-2 rounded bg-slate-50 border border-slate-200">
                                        <div class="font-bold text-slate-900 border-b border-slate-200 pb-1 mb-1 flex justify-between">
                                            <span>4. Audio-Visual & Central AC</span>
                                            <span class="font-mono font-bold text-slate-900">₹{{ selectedAvItems.reduce((s, i) => s + i.price, 0).toLocaleString('en-IN') }}</span>
                                        </div>
                                        <div class="text-slate-700 space-y-0.5 text-[10.5px]">
                                            <div>• Acoustic PA sound system, wireless mics & central air-conditioning.</div>
                                            <div class="text-[10px] text-slate-500">100% DG Genset silent power backup throughout function.</div>
                                        </div>
                                    </div>
                                </div>
                                <!-- Deliverables & Arrangements Footer -->
                                <div class="bg-slate-50 px-3 py-1.5 border-t border-slate-200 grid grid-cols-2 gap-2.5 text-[10.5px] text-slate-600">
                                    <div>
                                        <strong class="text-slate-800">Deliverables:</strong> Fine Bone China tableware, cutlery, glassware & uniformed banquet waiters.
                                    </div>
                                    <div>
                                        <strong class="text-slate-800">Guest Self-Arrangements:</strong> Photographer, Cinematography, Varmala & Personal Gift counters.
                                    </div>
                                </div>
                            </div>

                            <!-- Page 1 Bottom Signature Marker -->
                            <div class="pt-2 flex items-center justify-between text-[10.5px] text-slate-500 border-t border-slate-200">
                                <span>Hotel Pleasant View • A Unit of Senani Group • Civil Lines, Raebareli, UP</span>
                                <span class="font-mono font-bold text-slate-700">PAGE 1 OF 2 (COMMERCIAL & INFRASTRUCTURE SPECIFICATIONS)</span>
                            </div>
                        </div>

                        <!-- PAGE BREAK DIVIDER FOR PRINT & PDF ENGINE -->
                        <div class="pdf-page-break print:hidden my-3 border-t-2 border-dashed border-slate-300 relative text-center">
                            <span class="bg-white px-3 text-[10px] font-mono text-slate-400 font-bold uppercase tracking-widest relative -top-2.5">
                                --- PAGE 2 BREAK (CULINARY MENU & LEGAL SEAL) ---
                            </span>
                        </div>

                        <!-- ========================================================= -->
                        <!-- PAGE 2: OFFICIAL CULINARY MENU & CONTRACT AUTHORIZATION  -->
                        <!-- ========================================================= -->
                        <div class="print-page page-2 bg-white p-4 print:p-0 border border-slate-300 print:border-none rounded-xl print:rounded-none space-y-2" style="page-break-inside: avoid; break-inside: avoid;">
                            <!-- Page 2 Header Strip -->
                            <div class="flex items-center justify-between border-b-2 border-slate-900 pb-1.5">
                                <div class="flex items-center gap-3">
                                    <img src="/images/logo-dark.png" alt="Senani" class="h-10 w-auto object-contain" />
                                    <div>
                                        <div class="text-[12.5px] font-serif font-black tracking-wider text-slate-950 uppercase">Hotel Pleasant View • Catering Services</div>
                                        <div class="text-[11px] font-bold text-amber-900">
                                            {{ form.isQuotationMode ? 'OFFICIAL BANQUET CULINARY QUOTATION & COMPLETE MENU CATALOG' : 'OFFICIAL BANQUET CULINARY TASTING MENU SPECIFICATIONS' }}
                                        </div>
                                    </div>
                                </div>
                                <div class="text-right">
                                    <div class="text-[10.5px] font-mono font-black text-slate-900">
                                        {{ currentMenuCatalog.title }} (@ ₹{{ effectiveMenuRate }}/pax)
                                    </div>
                                    <div class="text-[10px] font-mono text-slate-600">
                                        Guaranteed for {{ form.paxGuaranteed }} Guests • Voucher #{{ form.voucherNo }}
                                    </div>
                                </div>
                            </div>

                            <!-- Executive Culinary Tasting Menu / Quotation Proposal -->
                            <div class="border border-slate-300 rounded-lg overflow-hidden bg-white">
                                <div class="bg-amber-950 text-amber-200 px-3 py-1 flex items-center justify-between text-xs font-bold">
                                    <div class="flex items-center gap-2">
                                        <span class="text-[11px]">{{ form.isQuotationMode ? '📋 BANQUET MENU QUOTATION - COMPLETE CULINARY OFFER' : '👑 CONFIRMED ROYAL BANQUET TASTING MENU' }}</span>
                                        <span class="text-[10px] font-normal text-amber-300 font-mono">
                                            ({{ confirmedMenuCategories.length }} Specialized Courses{{ form.isQuotationMode ? ' • All Food Items Offered' : '' }})
                                        </span>
                                    </div>
                                    <span class="text-[10px] font-mono bg-amber-900/80 px-2 py-0.5 rounded text-white border border-amber-700">
                                        {{ form.isQuotationMode ? 'OFFICIAL QUOTATION' : `Catering Code: SEC-${form.voucherNo}-${form.menuRateTier}` }}
                                    </span>
                                </div>

                                <div class="p-1.5 grid grid-cols-2 gap-1.5 text-[10px]">
                                    <div
                                        v-for="cat in confirmedMenuCategories"
                                        :key="cat.key"
                                        class="p-1.5 rounded bg-slate-50 border border-slate-200 space-y-0.5"
                                    >
                                        <div class="flex items-center justify-between border-b border-slate-200 pb-0.5">
                                            <span class="font-black text-slate-900 text-[10.5px] uppercase tracking-wide flex items-center gap-1">
                                                <span>{{ cat.icon }}</span>
                                                <span>{{ cat.label }}</span>
                                            </span>
                                            <span v-if="form.isQuotationMode" class="text-[9px] font-mono font-bold px-1.5 py-0.2 rounded bg-purple-100 text-purple-900 border border-purple-200">
                                                All {{ cat.items.length }} (Quota: {{ cat.quota }})
                                            </span>
                                            <span v-else class="text-[9px] font-mono font-bold px-1 py-0.2 rounded bg-amber-100 text-amber-900 border border-amber-200">
                                                {{ cat.items.length }} Items
                                            </span>
                                        </div>
                                        <div class="text-[9.5px] text-slate-700 leading-snug pt-0.5">
                                            <span v-for="(dish, dIdx) in cat.items" :key="dish" class="inline">
                                                <span class="text-amber-700 font-bold mr-0.5">•</span>
                                                <span class="font-semibold text-slate-900">{{ dish }}</span>
                                                <span v-if="dIdx < cat.items.length - 1" class="text-slate-400 mr-1.5">,</span>
                                            </span>
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <!-- Official Booking Terms & Conditions -->
                            <div class="border border-slate-300 rounded-lg p-2 bg-slate-50 text-[10px] text-slate-700 space-y-0.5">
                                <div class="font-bold text-slate-900 text-[10.5px] border-b border-slate-200 pb-0.5 flex items-center justify-between">
                                    <span>OFFICIAL BOOKING TERMS & CANCELLATION POLICY</span>
                                    <span class="font-mono text-[9px] text-slate-400">Hotel Pleasant View Statutory Contract</span>
                                </div>
                                <ol class="list-decimal list-inside space-y-0.5 leading-snug">
                                    <li><strong>Guaranteed Attendance Billing</strong>: Billed for contracted minimum guarantee ({{ form.paxGuaranteed }} Pax) even if actual attendance is lower. Extra pax billed at contracted per-plate rate.</li>
                                    <li><strong>Slot Timings</strong>: Event timings ({{ form.timeFrom }} to {{ form.timeTo }}) must be strictly adhered to. Extension requires prior management approval and incurs overtime charges.</li>
                                    <li><strong>Prohibitions</strong>: Outside food/liquor, commercial firecrackers, and hazardous materials strictly barred on hotel premises without statutory municipal permits.</li>
                                    <li><strong>Cancellation Policy</strong>: Advance token deposit is non-refundable and non-transferable under any circumstances upon contract locking.</li>
                                    <li><strong>Settlement</strong>: 100% net balance (₹{{ balanceDueAmount.toLocaleString('en-IN') }}) must be cleared before event commencement prior to hall key handover.</li>
                                </ol>
                            </div>

                            <!-- Digital Integrity Seal & Barcode ("Ptla sa Barcode") -->
                            <div class="p-2 rounded-lg border border-slate-300 bg-slate-50 flex items-center justify-between gap-2 text-xs">
                                <div class="flex items-center gap-2.5">
                                    <!-- Scannable QR Code -->
                                    <div class="flex flex-col items-center bg-white p-1 rounded border border-slate-300 shadow-2xs shrink-0">
                                        <img v-if="qrCodeDataUrl" :src="qrCodeDataUrl" alt="Verification QR" class="h-11 w-11" />
                                        <span class="text-[9.5px] font-mono text-slate-500 font-bold mt-0.5">Scan to Verify</span>
                                    </div>
                                    <div>
                                        <div class="flex items-center gap-1.5">
                                            <ShieldCheck class="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                                            <span class="text-[10px] font-black uppercase tracking-wider text-slate-900">Official Digital Integrity Seal</span>
                                            <span v-if="form.isLocked" class="text-[9px] font-bold font-mono px-1 py-0.5 rounded bg-emerald-100 text-emerald-800 border border-emerald-300">
                                                🔒 SEALED & FROZEN
                                            </span>
                                            <span v-else class="text-[9px] font-bold font-mono px-1 py-0.5 rounded bg-amber-100 text-amber-800 border border-amber-300">
                                                🔓 UNLOCKED DRAFT
                                            </span>
                                        </div>
                                        <div class="text-[10.5px] font-mono text-slate-700 mt-0.5">
                                            Auth Token: <strong class="text-purple-900">{{ form.digitalSignature || `SN-SIG-${form.voucherNo}` }}</strong>
                                        </div>
                                        <div class="text-[9.5px] text-slate-500 mt-0.5">
                                            Sealed by: <strong>{{ form.lockedBy || 'Banquet Operations Manager' }}</strong> • {{ form.lockedAt || form.inquiryDate }}
                                        </div>
                                        <div class="text-[10px] text-purple-700 font-medium">
                                            Scan QR with smartphone to inspect tamper-evident audit log.
                                        </div>
                                    </div>
                                </div>

                                <!-- High-Resolution Barcode (Base64 PNG Image - Always Visible!) -->
                                <div class="flex flex-col items-center bg-white px-2.5 py-1 rounded border border-slate-300 shadow-2xs shrink-0">
                                    <img v-if="barcodeDataUrl" :src="barcodeDataUrl" alt="Digital Signature Barcode" class="h-5 w-36 object-contain" />
                                    <svg v-else ref="barcodeSvgPrint" class="h-5 w-36"></svg>
                                    <span class="text-[9px] font-mono font-bold text-slate-700 mt-0.5">
                                        {{ form.digitalSignature || `SN-SIG-${form.voucherNo}` }}
                                    </span>
                                </div>
                            </div>

                            <!-- Dual Authorized Signatures with Official Senani Seal -->
                            <div class="pt-2 grid grid-cols-2 gap-6 text-center text-[10px] border-t border-slate-200">
                                <div>
                                    <div class="border-t-2 border-slate-800 pt-0.5 font-bold text-slate-900">Accepted & Confirmed By (Guest / Host)</div>
                                    <div class="text-[10px] text-slate-600 font-mono">{{ form.guestName }} (Ph: {{ form.phonePrimary }})</div>
                                </div>
                                <div class="flex flex-col items-center">
                                    <div class="flex items-center gap-1.5 mb-0.5">
                                        <img src="/images/emblem-dark.png" alt="Senani" class="h-4.5 w-auto object-contain" />
                                        <span class="text-[10px] font-mono font-bold text-amber-950 uppercase tracking-wider">Hotel Pleasant View Official Seal</span>
                                    </div>
                                    <div class="w-full border-t-2 border-slate-800 pt-0.5 font-bold text-slate-900">For Hotel Pleasant View (Authorized Officer)</div>
                                    <div class="text-[10px] text-emerald-800 font-bold font-mono">{{ authorityLevel.signatureLabel }}</div>
                                </div>
                            </div>

                            <!-- Corporate Footer -->
                            <div class="flex items-center justify-between text-[9.5px] text-slate-500 pt-1 border-t border-slate-200">
                                <span>Hotel Pleasant View • A Unit of Senani Group • Manika Cinema Road, Gandhi Nagar, Civil Lines, Raebareli, UP - 229001</span>
                                <span class="font-mono font-bold text-slate-700">PAGE 2 OF 2 (CULINARY & LEGAL AGREEMENT)</span>
                            </div>
                        </div>

                    </div>
                </div>
            </div>

            <!-- ===================================================== -->
            <!-- SHARE MENU SELECTION LINK MODAL                      -->
            <!-- ===================================================== -->
            <div
                v-if="showShareModal"
                class="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in"
            >
                <div class="w-full max-w-md bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-4">
                    <div class="flex items-center justify-between border-b border-slate-100 pb-2.5">
                        <div class="flex items-center gap-2">
                            <div class="p-2 rounded-xl bg-purple-100 text-[#673DE6]">
                                <Share2 class="h-4 w-4" />
                            </div>
                            <div>
                                <h3 class="text-sm font-bold text-slate-900">Share Menu Selection with Guest</h3>
                                <p class="text-[11px] text-slate-500 font-mono">Voucher #{{ form.voucherNo }} • {{ form.guestName }}</p>
                            </div>
                        </div>
                        <button
                            type="button"
                            @click="showShareModal = false"
                            class="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                        >
                            <X class="h-4 w-4" />
                        </button>
                    </div>

                    <div class="space-y-3.5 text-xs">
                        <p class="text-slate-600 text-[11px] leading-relaxed">
                            Share this private portal link with the guest. They can review the menu options, check off desired dishes, customize breakfast/baina services, and save preferences.
                        </p>

                        <!-- Direct URL Box -->
                        <div>
                            <label class="block text-[10px] font-bold text-slate-500 uppercase mb-1">Direct Guest Selection URL</label>
                            <div class="flex items-center gap-2">
                                <input
                                    type="text"
                                    readonly
                                    :value="getGuestPortalUrl"
                                    class="flex-1 h-8.5 rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-mono text-[11px] text-slate-800 focus:outline-none select-all"
                                />
                                <button
                                    type="button"
                                    @click="copyGuestLink"
                                    class="h-8.5 px-3 rounded-lg bg-slate-800 hover:bg-slate-900 text-white font-bold text-xs flex items-center gap-1 transition cursor-pointer"
                                >
                                    <Check v-if="copySuccess" class="h-3.5 w-3.5 text-emerald-400" />
                                    <Copy v-else class="h-3.5 w-3.5" />
                                    <span>{{ copySuccess ? 'Copied!' : 'Copy' }}</span>
                                </button>
                            </div>
                        </div>

                        <!-- WhatsApp Share -->
                        <button
                            type="button"
                            @click="shareOnWhatsApp"
                            class="w-full py-2.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-bold flex items-center justify-center gap-2 shadow-xs transition cursor-pointer"
                        >
                            <span>💬 Send via WhatsApp to {{ form.phonePrimary }}</span>
                        </button>

                        <!-- Preview in New Tab -->
                        <a
                            :href="getGuestPortalUrl"
                            target="_blank"
                            class="w-full py-2 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold flex items-center justify-center gap-1.5 transition text-center"
                        >
                            <ExternalLink class="h-3.5 w-3.5" />
                            <span>Preview Guest Portal in New Tab</span>
                        </a>
                    </div>
                </div>
            </div>

            <!-- ===================================================== -->
            <!-- DIGITAL AUDIT TRAIL & REVISION HISTORY MODAL          -->
            <!-- ===================================================== -->
            <div
                v-if="showAuditModal"
                class="fixed inset-0 z-60 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in"
            >
                <div class="w-full max-w-xl bg-white rounded-2xl border border-slate-200 shadow-2xl p-5 space-y-4 max-h-[85vh] flex flex-col">
                    <div class="flex items-center justify-between border-b border-slate-100 pb-2.5">
                        <div class="flex items-center gap-2">
                            <div class="p-2 rounded-xl bg-purple-100 text-[#673DE6]">
                                <History class="h-4 w-4" />
                            </div>
                            <div>
                                <h3 class="text-sm font-bold text-slate-900">Banquet Voucher Audit Trail & Revisions</h3>
                                <p class="text-[11px] text-slate-500 font-mono">Voucher #{{ form.voucherNo }} • {{ form.guestName }}</p>
                            </div>
                        </div>
                        <button
                            type="button"
                            @click="showAuditModal = false"
                            class="text-slate-400 hover:text-slate-700 p-1 cursor-pointer"
                        >
                            <X class="h-4 w-4" />
                        </button>
                    </div>

                    <!-- Timeline Content -->
                    <div class="flex-1 overflow-y-auto pr-1 space-y-4 text-xs custom-scrollbar">
                        <div v-if="!form.auditLog || !form.auditLog.length" class="text-center py-8 text-slate-400">
                            No revision logs recorded yet for this voucher.
                        </div>
                        <div v-else class="relative pl-5 border-l-2 border-slate-200 space-y-4">
                            <div
                                v-for="entry in form.auditLog"
                                :key="entry.id"
                                class="relative group"
                            >
                                <div
                                    class="absolute -left-[27px] top-0 h-4 w-4 rounded-full flex items-center justify-center border text-[9px]"
                                    :class="{
                                        'bg-emerald-500 text-white border-emerald-200': entry.action === 'locked',
                                        'bg-amber-500 text-white border-amber-200': entry.action === 'unlocked',
                                        'bg-blue-500 text-white border-blue-200': entry.action === 'updated',
                                        'bg-purple-500 text-white border-purple-200': entry.action === 'created',
                                    }"
                                >
                                    <Lock v-if="entry.action === 'locked'" class="h-2 w-2" />
                                    <Unlock v-else-if="entry.action === 'unlocked'" class="h-2 w-2" />
                                    <Check v-else-if="entry.action === 'created'" class="h-2 w-2" />
                                    <span v-else>✏️</span>
                                </div>

                                <div class="p-2.5 rounded-lg bg-slate-50 border border-slate-200 space-y-1">
                                    <div class="flex items-center justify-between">
                                        <div class="flex items-center gap-1.5">
                                            <span
                                                class="font-black uppercase tracking-wider text-[9px] px-1.5 py-0.5 rounded"
                                                :class="{
                                                    'bg-emerald-100 text-emerald-800': entry.action === 'locked',
                                                    'bg-amber-100 text-amber-800': entry.action === 'unlocked',
                                                    'bg-blue-100 text-blue-800': entry.action === 'updated',
                                                    'bg-purple-100 text-purple-800': entry.action === 'created',
                                                }"
                                            >
                                                {{ entry.action.toUpperCase() }}
                                            </span>
                                            <span class="font-bold text-slate-800">{{ entry.actor }}</span>
                                        </div>
                                        <span class="text-[10px] font-mono text-slate-400">{{ entry.timestamp }}</span>
                                    </div>

                                    <p class="text-[11px] text-slate-600">{{ entry.details }}</p>

                                    <div v-if="entry.digitalSignature" class="p-1 rounded bg-white border border-slate-200 font-mono text-[10px] text-amber-800">
                                        Digital Signature Token: <strong>{{ entry.digitalSignature }}</strong>
                                    </div>

                                    <div v-if="entry.previousSignature" class="text-[9.5px] font-mono text-slate-400">
                                        Previous Seal Voided: <span class="line-through text-slate-500">{{ entry.previousSignature }}</span>
                                    </div>

                                    <div v-if="entry.changes && entry.changes.length" class="mt-1 pt-1 border-t border-slate-200/80 space-y-0.5">
                                        <div class="text-[9.5px] font-bold text-slate-500 uppercase">Recorded Updates:</div>
                                        <div
                                            v-for="(chg, cIdx) in entry.changes"
                                            :key="cIdx"
                                            class="text-[10.5px] text-blue-700 bg-blue-50 px-1.5 py-0.5 rounded border border-blue-200 font-medium"
                                        >
                                            • {{ chg }}
                                        </div>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div class="pt-2 border-t border-slate-100 flex items-center justify-between">
                        <a
                            :href="`/verify/voucher?v=${form.voucherNo}`"
                            target="_blank"
                            class="text-xs font-bold text-purple-700 hover:text-purple-800 flex items-center gap-1"
                        >
                            <span>Open Public Verification Page</span>
                            <ExternalLink class="h-3 w-3" />
                        </a>
                        <button
                            type="button"
                            @click="showAuditModal = false"
                            class="px-3 py-1.5 rounded-lg bg-slate-800 text-white font-bold text-xs hover:bg-slate-900 cursor-pointer transition"
                        >
                            Close
                        </button>
                    </div>
                </div>
            </div>

        </div>
    </div>
</template>

<style scoped>
/* Custom Minimal Scrollbar inside Wizard */
.custom-scrollbar::-webkit-scrollbar {
    width: 5px;
    height: 5px;
}
.custom-scrollbar::-webkit-scrollbar-track {
    background: transparent;
}
.custom-scrollbar::-webkit-scrollbar-thumb {
    background: rgba(148, 163, 184, 0.35);
    border-radius: 9999px;
}
.custom-scrollbar::-webkit-scrollbar-thumb:hover {
    background: rgba(100, 116, 139, 0.65);
}
</style>
