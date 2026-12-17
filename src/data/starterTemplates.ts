import { StarterTemplate } from '../types/trip';

/**
 * Starter road-trip templates store ONLY descriptive search queries and
 * traveler note prompts. All real place names, formatted addresses, Place IDs,
 * and coordinates are resolved live at runtime via Google Maps Places API (New).
 */
export const STARTER_TEMPLATES: StarterTemplate[] = [
  {
    id: 'pch-california',
    title: 'Pacific Coast Highway',
    region: 'California Coast',
    dayCount: 3,
    description:
      'Coastal cliffs, arched bridges, and ocean pullouts heading south along Highway 1.',
    dayTitles: {
      1: 'Bay Crossing to Monterey Peninsula',
      2: 'Big Sur Cliffs & Waterfalls',
      3: 'Central Coast to Santa Barbara',
    },
    stopQueries: [
      {
        query: 'Golden Gate Bridge Vista Point Sausalito California',
        day: 1,
        category: 'Overlook',
        stayMinutes: 30,
        bestTime: 'Morning',
        note: 'Start early before coastal fog lifts; east viewing lot frames the bridge towers and bay.',
      },
      {
        query: 'Bixby Creek Bridge Big Sur California',
        day: 2,
        category: 'Coastal Pullout',
        stayMinutes: 40,
        bestTime: 'Late Morning',
        note: 'Pull into the northside turnout for wide-angle bridge canyon views without crossing traffic.',
      },
      {
        query: 'McWay Falls Overlook Big Sur California',
        day: 2,
        category: 'Trailhead',
        stayMinutes: 60,
        bestTime: 'Afternoon',
        note: 'Short accessible cliffside trail leads directly to the tidefall cove vista.',
      },
      {
        query: 'Stearns Wharf Santa Barbara California',
        day: 3,
        category: 'Historic Town',
        stayMinutes: 90,
        bestTime: 'Sunset',
        note: 'Golden hour stroll along the timber pier with mountain backdrop views.',
      },
    ],
  },
  {
    id: 'blue-ridge-byway',
    title: 'Blue Ridge Scenic Drive',
    region: 'Appalachian Highlands',
    dayCount: 2,
    description:
      'Ridge-line overlooks, historic watermills, and sweeping mountain viaduct curves.',
    dayTitles: {
      1: 'Skyline Ridges & Historic Mill',
      2: 'High Country Viaduct to Asheville',
    },
    stopQueries: [
      {
        query: 'Shenandoah National Park Dickey Ridge Visitor Center Virginia',
        day: 1,
        category: 'National Park',
        stayMinutes: 45,
        bestTime: 'Morning',
        note: 'Pick up trail maps and check ridge visibility before cruising south along the crest.',
      },
      {
        query: 'Mabry Mill Meadows of Dan Virginia',
        day: 1,
        category: 'Historic Town',
        stayMinutes: 60,
        bestTime: 'Midday',
        note: 'Classic reflection pond framing the gristmill wheel; calmest water before noon.',
      },
      {
        query: 'Linn Cove Viaduct Blue Ridge Parkway North Carolina',
        day: 2,
        category: 'Overlook',
        stayMinutes: 45,
        bestTime: 'Morning',
        note: 'Walk the short Tanawha Trail spur from the visitor center for elevated curve views.',
      },
      {
        query: 'Craggy Gardens Visitor Center Blue Ridge Parkway',
        day: 2,
        category: 'Trailhead',
        stayMinutes: 75,
        bestTime: 'Late Afternoon',
        note: 'Short steep climb to the grassy bald pinnacle for 360-degree Appalachian ridges.',
      },
    ],
  },
  {
    id: 'southwest-canyons',
    title: 'Red Rock Canyons Loop',
    region: 'Southern Utah',
    dayCount: 3,
    description:
      'Sandstone monoliths, high-elevation hoodoo amphitheaters, and desert scenic byways.',
    dayTitles: {
      1: 'Zion Canyon Wall Approaches',
      2: 'Hoodoos & Scenic Byway 12',
      3: 'Capitol Reef Orchards & Arches',
    },
    stopQueries: [
      {
        query: 'Zion Canyon Visitor Center Springdale Utah',
        day: 1,
        category: 'National Park',
        stayMinutes: 120,
        bestTime: 'Morning',
        note: 'Park early at the visitor center lot; dramatic morning light hits the west canyon walls.',
      },
      {
        query: 'Bryce Canyon Inspiration Point Utah',
        day: 2,
        category: 'Overlook',
        stayMinutes: 60,
        bestTime: 'Sunrise',
        note: 'Layered upper and lower viewpoints across the main hoodoo amphitheater; pack a warm layer.',
      },
      {
        query: 'Capitol Reef National Park Visitor Center Utah',
        day: 3,
        category: 'National Park',
        stayMinutes: 90,
        bestTime: 'Midday',
        note: 'Stop at the historic Fruita orchards and drive the paved scenic road through the red cliffs.',
      },
      {
        query: 'Arches National Park Visitor Center Moab Utah',
        day: 3,
        category: 'Overlook',
        stayMinutes: 90,
        bestTime: 'Sunset',
        note: 'Check timed entry windows in advance and head to the windows section for sunset glow.',
      },
    ],
  },
];
