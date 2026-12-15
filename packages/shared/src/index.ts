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
  parkingChargeInr: number;
  platformFeeInr: number;
  gstInr: number;
  discountInr?: number;
  totalInr: number;
  ownerShareInr: number;
  commissionPercent: number;
}
