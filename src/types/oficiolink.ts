export type TradeCategoryId =
  | 'todos'
  | 'electricidad'
  | 'plomeria'
  | 'carpinteria'
  | 'herreria'
  | 'climatizacion'
  | 'pintura'
  | 'albanileria'
  | 'cerrajeria';

export interface TradeCategory {
  id: TradeCategoryId;
  name: string;
  shortName: string;
  description: string;
  iconName: string;
  specialistsCount: number;
  avgRateMXN: string;
  popularTags: string[];
}

export interface PortfolioProject {
  id: string;
  title: string;
  category: string;
  location: string;
  completedDate: string;
  duration: string;
  approxCostMXN: number;
  description: string;
  technicalChallenge: string;
  solutionApplied: string;
  materialsUsed: string[];
  beforeImage: string;
  afterImage: string;
  galleryImages: string[];
  clientQuote?: {
    clientName: string;
    comment: string;
    rating: number;
  };
}

export interface VerifiedReview {
  id: string;
  clientName: string;
  clientAvatar: string;
  clientZone: string;
  serviceTitle: string;
  date: string;
  verifiedServiceId: string;
  overallRating: number;
  metrics: {
    punctuality: number;
    quality: number;
    cleanliness: number;
    fairPrice: number;
  };
  comment: string;
  projectPhoto?: string;
}

export interface Specialist {
  id: string;
  name: string;
  headline: string;
  primaryTrade: TradeCategoryId;
  primaryTradeLabel: string;
  secondaryTrades: string[];
  avatar: string;
  coverImage: string;
  verified: boolean;
  verificationDetails: {
    ineVerified: boolean;
    biometricSelfie: boolean;
    addressVerified: boolean;
    backgroundCheck: boolean;
    verifiedSince: string;
    badgeCode: string;
    validationHash?: string;
  };
  city: string;
  coverageZones: string[];
  yearsExperience: number;
  completedJobs: number;
  responseTime: string;
  emergency247: boolean;
  baseDiagnosticFeeMXN: number;
  hourlyOrProjectRangeMXN: string;
  rating: number;
  reviewsCount: number;
  ratingBreakdown: {
    punctuality: number;
    quality: number;
    cleanliness: number;
    fairPrice: number;
  };
  bio: string;
  certifications: string[];
  toolsAndWarranty: string[];
  portfolio: PortfolioProject[];
  reviews: VerifiedReview[];
}

export type ServiceRequestStatus =
  | 'requested'
  | 'quoted'
  | 'in_progress'
  | 'completed'
  | 'cancelled';

export type UrgencyLevel = 'emergencia_hoy' | 'proximos_dias' | 'programado';

export interface ServiceRequest {
  id: string;
  folio: string;
  clientId: string;
  specialistId: string;
  clientName: string;
  specialistName: string;
  specialistTrade: string;
  specialistAvatar?: string;
  clientZone: string;
  problemTitle: string;
  problemDescription: string;
  urgency: UrgencyLevel;
  suggestedDate: string;
  /** Fecha y hora sugeridas (ISO); las solicitudes antiguas solo tienen suggestedDate */
  suggestedAt?: string;
  estimatedBudgetMXN: number;
  quotedAmountMXN?: number;
  quoteNotes?: string;
  warrantyDays?: number;
  /** Rutas dentro del bucket privado `request-photos` */
  issuePhotos: string[];
  status: ServiceRequestStatus;
  createdAt: string;
  completedAt?: string;
  reviewed: boolean;
}

export type UserRole = 'client' | 'specialist' | 'admin';

export interface UserProfile {
  id: string;
  fullName: string;
  role: UserRole;
  city: string;
  avatarUrl?: string;
  isIdentityVerified: boolean;
  email: string;
}

export type IdentityStatus = 'none' | 'pending' | 'approved' | 'rejected';

export interface IdentityState {
  status: IdentityStatus;
  rejectionReason?: string;
  badgeCode?: string;
}

export interface IdentityReviewItem {
  id: string;
  specialistId: string;
  fullName: string;
  city: string;
  badgeCode: string;
  curp: string;
  claveElector: string;
  validationHash: string;
  createdAt: string;
  frontPath: string;
  backPath: string;
  selfiePath: string;
}

export type AppView =
  | 'landing'
  | 'explorer'
  | 'profile'
  | 'auth'
  | 'onboarding'
  | 'dashboard'
  | 'admin'
  | 'security';

export interface AppNotification {
  id: string;
  kind: string;
  title: string;
  body: string;
  createdAt: string;
  read: boolean;
}

export interface ReviewCase {
  id: string;
  specialistId: string;
  fullName: string;
  city: string;
  negativeCount: number;
  openedAt: string;
  recentReviews: { rating: number; comment: string; date: string }[];
}
