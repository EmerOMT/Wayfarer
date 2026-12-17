export type ScenicCategory =
  | 'Overlook'
  | 'National Park'
  | 'Coastal Pullout'
  | 'Historic Town'
  | 'Trailhead'
  | 'Food & Coffee'
  | 'Overnight Stay'
  | 'Custom Stop';

export const SCENIC_CATEGORIES: ScenicCategory[] = [
  'Overlook',
  'National Park',
  'Coastal Pullout',
  'Historic Town',
  'Trailhead',
  'Food & Coffee',
  'Overnight Stay',
  'Custom Stop',
];

export interface TripStop {
  id: string;
  placeId: string;
  name: string;
  address: string;
  lat: number;
  lng: number;
  day: number;
  category: ScenicCategory;
  stayMinutes: number;
  bestTime: string;
  note: string;
  googleMapsURI?: string;
  cachedAt: number;
}

export interface DayPlanMeta {
  day: number;
  title: string;
  summary: string;
}

export interface RouteModifiers {
  avoidHighways: boolean;
  avoidTolls: boolean;
}

export type UnitSystem = 'imperial' | 'metric';

export interface RoadTrip {
  id: string;
  title: string;
  startDate: string;
  unitSystem: UnitSystem;
  modifiers: RouteModifiers;
  dayCount: number;
  dayMeta: Record<number, DayPlanMeta>;
  stops: TripStop[];
  updatedAt: number;
}

export interface LegSummary {
  legIndex: number;
  fromStopId: string;
  toStopId: string;
  distanceMeters: number;
  durationMillis: number;
  path?: google.maps.LatLngLiteral[];
}

export interface ComputedRouteState {
  legs: LegSummary[];
  totalDistanceMeters: number;
  totalDurationMillis: number;
  loading: boolean;
  error: string | null;
}

export type SidebarTab = 'plan' | 'notes' | 'legs' | 'trips';

export interface StarterStopQuery {
  query: string;
  day: number;
  category: ScenicCategory;
  stayMinutes: number;
  bestTime: string;
  note: string;
}

export interface StarterTemplate {
  id: string;
  title: string;
  region: string;
  dayCount: number;
  description: string;
  dayTitles: Record<number, string>;
  stopQueries: StarterStopQuery[];
}
