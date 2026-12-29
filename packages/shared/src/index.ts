export type UserRole = 'CUSTOMER' | 'OWNER' | 'ADMIN';

export type ListingStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'CHANGES_REQUIRED'
  | 'RATE_PROPOSED'
  | 'APPROVED'
  | 'PAUSED'
  | 'REJECTED'
  | 'SUSPENDED';

export type ParkingType = 'COVERED' | 'OPEN' | 'STILT' | 'BASEMENT';

export type VehicleType =
  | 'TWO_WHEELER'
  | 'FOUR_WHEELER'
  | 'FOUR_WHEELER_SMALL'
  | 'FOUR_WHEELER_MEDIUM'
  | 'FOUR_WHEELER_BIG'
  | 'COMMERCIAL_AUTO_TRUCK'
  | 'ALL'
  | 'OTHER'
  | 'BIKE'
  | 'ACTIVA'
  | 'ELECTRIC_ACTIVA'
  | 'HATCHBACK'
  | 'SEDAN'
  | 'SUV';

export type BookingStatus =
  | 'HOLD'
  | 'CONFIRMED'
  | 'CHECKED_IN'
  | 'COMPLETED'
  | 'CANCELLED'
  | 'EXPIRED';

export type PaymentStatus = 'PENDING' | 'CAPTURED' | 'FAILED' | 'REFUNDED';

export interface PriceBreakdown {
  hours?: number;
  hourlyRateInr?: number;
  baseParkingInr?: number;
  evAddonInr?: number;
  cleanAddonInr?: number;
  parkingChargeInr: number;
  platformFeeInr: number;
  gstInr: number;
  discountInr?: number;
  coinsAppliedInr?: number;
  totalInr: number;
  ownerShareInr: number;
  commissionPercent: number;
}
