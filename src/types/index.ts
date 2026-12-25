export type Language = 'hi' | 'en';

export type AppMode = 'citizen' | 'officer';

export type OfficerRole = 'field_staff' | 'dept_officer' | 'cmo' | 'mayor' | 'admin';

export type CitizenTab = 'home' | 'report' | 'services' | 'nearby' | 'profile';

export type CitizenScreen =
  | 'home'
  | 'report'
  | 'services'
  | 'nearby'
  | 'profile'
  | 'complaints'
  | 'complaint_detail'
  | 'helplines'
  | 'bills'
  | 'garbage'
  | 'temple'
  | 'cityinfo'
  | 'notifications'
  | 'about'
  | 'faq'
  | 'terms'
  | 'privacy'
  | 'app_issues'
  | 'about_app'
  | 'achievements'
  | 'news'
  | 'tanker_booking'
  | 'jcb_booking';

export type ComplaintCategoryId =
  | 'water'
  | 'handpump'
  | 'streetlight'
  | 'sanitation'
  | 'roads'
  | 'drainage'
  | 'cattle'
  | 'other'
  | 'app_issue';

export type ComplaintStatus =
  | 'Registered'
  | 'Assigned'
  | 'In progress'
  | 'Resolved'
  | 'Closed'
  | 'Reopened';

export type EscalationLevel = 'none' | 'dept_head' | 'cmo' | 'president';

export type ActivityActorRole = 'citizen' | OfficerRole;

export interface ComplaintHistoryItem {
  id?: string;
  time: string;
  status: ComplaintStatus;
  note: string;
  by: string;
  byHi?: string;
  byEn?: string;
  actorRole?: ActivityActorRole;
  actorEmployeeId?: string | null;
  action?: string;
  actionHi?: string;
  remark?: string | null;
  prevAssignee?: string | null;
  prevAssigneeHi?: string | null;
  newAssignee?: string | null;
  newAssigneeHi?: string | null;
}

export interface Complaint {
  id: string;
  mobile: string;
  name: string;
  ward: number;
  category: ComplaintCategoryId;
  landmark: string;
  lat?: number;
  lng?: number;
  description?: string;
  beforePhoto?: string;
  afterPhoto?: string;
  createdAt: string;
  status: ComplaintStatus;
  assignedTo?: string;
  rating?: number;
  ratingComment?: string;
  history: ComplaintHistoryItem[];
}

export type PlaceTypeId =
  | 'hospital'
  | 'blood_bank'
  | 'police'
  | 'bank_atm'
  | 'post_office'
  | 'public_toilet'
  | 'petrol_pump'
  | 'lpg'
  | 'parking'
  | 'bus_taxi'
  | 'school'
  | 'library'
  | 'market'
  | 'dharamshala'
  | 'hotel';

export interface Place {
  id: string;
  type: PlaceTypeId;
  name: string;
  nameHi: string;
  address: string;
  addressHi: string;
  lat: number;
  lng: number;
  phone: string;
}

export interface Notice {
  id: string;
  type: 'notice' | 'tender' | 'navratri';
  titleHi: string;
  titleEn: string;
  bodyHi: string;
  bodyEn: string;
  date: string;
  refNo: string;
  createdAt?: string;
}

export interface TaxAccount {
  propertyId: string;
  ownerNameHi: string;
  ownerNameEn: string;
  ward: number;
  addressHi: string;
  addressEn: string;
  propertyTaxDue: number;
  waterTaxDue: number;
  lastPaidDate: string;
}

export interface Payment {
  id: string;
  receiptNo: string;
  propertyId: string;
  taxType: 'property' | 'water';
  amount: number;
  method: 'UPI' | 'Card';
  paidAt: string;
  payerName: string;
}

export interface RouteStop {
  nameHi: string;
  nameEn: string;
  ward: number;
  lat: number;
  lng: number;
  etaOffsetMin: number;
}

export interface Route {
  id: string;
  vehicleNo: string;
  driverNameHi: string;
  driverNameEn: string;
  wardsCovered: number[];
  scheduleHi: string;
  scheduleEn: string;
  status?: 'on_route' | 'delayed' | 'completed';
  statusNoteHi?: string;
  statusNoteEn?: string;
  stops: RouteStop[];
}

export interface FestivalEvent {
  id: string;
  dateHi: string;
  dateEn: string;
  titleHi: string;
  titleEn: string;
  detailsHi: string;
  detailsEn: string;
  crowdLevel: 'low' | 'medium' | 'high';
}

export interface Contact {
  id: string;
  departmentHi: string;
  departmentEn: string;
  officerNameHi: string;
  officerNameEn: string;
  designationHi: string;
  designationEn: string;
  phone: string;
  officeHoursHi: string;
  officeHoursEn: string;
}

export interface WardDirectoryEntry {
  ward: number;
  areaHi: string;
  areaEn: string;
  councillorHi: string;
  councillorEn: string;
  wardOfficerHi: string;
  wardOfficerEn: string;
  phone: string;
}

export interface CertificateApplication {
  applicationId: string;
  type: 'birth' | 'death' | 'building';
  applicantHi: string;
  applicantEn: string;
  ward: number;
  submittedDate: string;
  statusHi: string;
  statusEn: string;
  remarksHi: string;
  remarksEn: string;
}

export interface LostAndFoundReport {
  id: string;
  type: 'lost' | 'found';
  itemHi: string;
  location: string;
  contactName: string;
  contactPhone: string;
  createdAt: string;
}

export interface AppNotification {
  id: string;
  titleHi: string;
  titleEn: string;
  bodyHi: string;
  bodyEn: string;
  time: string;
  read: boolean;
  channel: 'SMS' | 'Push' | 'Info';
  complaintId?: string;
  targetMobile?: string;
  targetEmployeeId?: string;
}

export interface CitizenProfile {
  isAuthenticated: boolean;
  mobile: string;
  name: string;
  ward: number;
}

export interface CitizenAccount {
  mobile: string;
  name: string;
  ward: number;
  pin?: string;
  registeredAt: string;
  deletedAt?: string;
}

export interface OfficerStaff {
  id: string;
  nameHi: string;
  nameEn: string;
  department: ComplaintCategoryId | 'all';
  wards: number[];
}

export interface Employee extends OfficerStaff {
  empCode: string;
  mobile: string;
  pin: string;
  role: OfficerRole;
  active: boolean;
  createdAt?: string;
}

export interface ParkingZoneStatus {
  id: string;
  nameHi: string;
  nameEn: string;
  available: number;
  capacity: number;
  status: 'open' | 'tight' | 'full';
}

export interface DarshanTimingItem {
  id: string;
  labelHi: string;
  labelEn: string;
  time: string;
}

export interface TempleLiveFeed {
  crowdLevel: 'low' | 'medium' | 'high';
  ropewayStatusHi: string;
  ropewayStatusEn: string;
  stairsNoteHi: string;
  stairsNoteEn: string;
  toiletsWaterNoteHi: string;
  toiletsWaterNoteEn: string;
  parkingZones: ParkingZoneStatus[];
  darshanTimings: DarshanTimingItem[];
  updatedAt: string;
}

export interface HelplineItem {
  id: string;
  titleHi: string;
  titleEn: string;
  subtitleHi: string;
  subtitleEn: string;
  sampleNumber: string;
  category: 'fire' | 'ambulance' | 'police' | 'municipal' | 'women' | 'electricity';
}

export interface AchievementItem {
  id: string;
  titleHi: string;
  titleEn: string;
  category: 'roads' | 'sanitation' | 'water' | 'pilgrim' | 'beautification' | 'energy';
  categoryLabelHi: string;
  categoryLabelEn: string;
  descriptionHi: string;
  descriptionEn: string;
  completionDate: string;
  ward?: number;
  wardNameHi?: string;
  wardNameEn?: string;
  budget?: string;
  keyMetric?: {
    value: string;
    labelHi: string;
    labelEn: string;
  };
  photoBefore?: string;
  photoAfter?: string;
  photo?: string;
  photos?: string[];
  statusBadgeHi: string;
  statusBadgeEn: string;
  createdAt?: string;
}

export interface NewsItem {
  id: string;
  titleHi: string;
  titleEn: string;
  category: 'announcement' | 'sanitation' | 'water' | 'temple' | 'civic' | 'alert';
  categoryLabelHi: string;
  categoryLabelEn: string;
  date: string;
  timeHi: string;
  timeEn: string;
  isToday: boolean;
  isBreaking?: boolean;
  summaryHi: string;
  summaryEn: string;
  contentHi: string;
  contentEn: string;
  sourceDeptHi: string;
  sourceDeptEn: string;
  photo?: string;
  photos?: string[];
  createdAt?: string;
  updatedAt?: string;
}

export interface WaterTankerBooking {
  id: string; // e.g. 'WT-2026-0001'
  citizenMobile: string;
  citizenName: string;
  ward: number;
  deliveryAddress: string;
  lat: number;
  lng: number;
  deliveryDate: string;
  deliverySlot: 'morning' | 'afternoon' | 'evening';
  capacityLiters: number; // 3000 | 5000 | 10000
  purpose: string;
  remarks?: string;
  status: 'Pending' | 'Approved' | 'Dispatched' | 'Delivered' | 'Cancelled';
  bookedAt: string;
  vehicleNo?: string;
  driverName?: string;
  driverPhone?: string;
}

export interface JcbBooking {
  id: string; // e.g. 'JCB-2026-0001'
  citizenMobile: string;
  citizenName: string;
  ward: number;
  worksiteAddress: string;
  lat: number;
  lng: number;
  bookingDate: string;
  shift: 'morning' | 'afternoon' | 'fullday';
  machineryType: 'backhoe_loader' | 'mini_excavator' | 'tipper_dumper';
  workType: string;
  durationHours: number;
  remarks?: string;
  status: 'Pending' | 'Approved' | 'Dispatched' | 'Completed' | 'Cancelled';
  bookedAt: string;
  operatorName?: string;
  operatorPhone?: string;
}
