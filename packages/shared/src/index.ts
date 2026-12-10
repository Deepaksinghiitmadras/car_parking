export type UserRole = 'CUSTOMER' | 'OWNER' | 'ADMIN' | 'GUARD';

export type ListingStatus =
  | 'DRAFT'
  | 'SUBMITTED'
  | 'UNDER_REVIEW'
  | 'CHANGES_REQUIRED'
  | 'APPROVED'
  | 'PAUSED'
  | 'REJECTED'
  | 'SUSPENDED';

export type ParkingType = 'COVERED' | 'OPEN' | 'BASEMENT' | 'STILT';

export type VehicleType = 'HATCHBACK' | 'SEDAN' | 'SUV' | 'TWO_WHEELER';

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
